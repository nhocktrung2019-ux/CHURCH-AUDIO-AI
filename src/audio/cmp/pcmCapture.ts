import type { CmpDeviceSnapshot, CmpTakeQuality } from "./types";

export type PcmCaptureResult = {
  samples: Float32Array;
  wavBytes: ArrayBuffer;
  device: CmpDeviceSnapshot;
  quality: CmpTakeQuality;
  durationSeconds: number;
};


export type PcmFrameChunk = { frameOffset: number; data: Float32Array };

/** Reassembles audio by absolute frame offset; missing frames remain zero-filled and are counted. */
export function assemblePcmFrames(chunks: readonly PcmFrameChunk[], totalFrames: number): { samples: Float32Array; dropoutFrames: number; overlapFrames: number } {
  if (!Number.isSafeInteger(totalFrames) || totalFrames < 0) throw new Error("Tổng số frame PCM không hợp lệ.");
  const ordered = chunks.map((chunk, index) => ({ chunk, index })).sort(
    (a, b) => a.chunk.frameOffset - b.chunk.frameOffset || a.index - b.index,
  );
  for (const { chunk } of ordered) {
    if (!Number.isSafeInteger(chunk.frameOffset) || chunk.frameOffset < 0 ||
        !(chunk.data instanceof Float32Array) ||
        !Number.isSafeInteger(chunk.frameOffset + chunk.data.length)) {
      throw new Error("Chunk PCM có offset hoặc dữ liệu không hợp lệ.");
    }
  }
  const samples = new Float32Array(totalFrames);
  let cursor = 0;
  let dropoutFrames = 0;
  let overlapFrames = 0;
  for (const { chunk } of ordered) {
    if (chunk.frameOffset > cursor) dropoutFrames += chunk.frameOffset - cursor;
    if (chunk.frameOffset < cursor) overlapFrames += Math.min(cursor - chunk.frameOffset, chunk.data.length);
    if (chunk.frameOffset < totalFrames) {
      const available = Math.min(chunk.data.length, totalFrames - chunk.frameOffset);
      samples.set(chunk.data.subarray(0, available), chunk.frameOffset);
    }
    cursor = Math.max(cursor, chunk.frameOffset + chunk.data.length);
  }
  if (cursor < totalFrames) dropoutFrames += totalFrames - cursor;
  return { samples, dropoutFrames, overlapFrames };
}

const WORKLET_SOURCE = `
class CmpPcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frames = 0;
    this.port.onmessage = event => {
      if (event.data && event.data.type === "stop") this.port.postMessage({ type: "stopped", frames: this.frames });
    };
  }
  process(inputs) {
    const channels = inputs[0];
    if (!channels || !channels.length || !channels[0].length) return true;
    const length = channels[0].length;
    const mono = new Float32Array(length);
    for (let c = 0; c < channels.length; c++) {
      const source = channels[c];
      for (let i = 0; i < length; i++) mono[i] += source[i] / channels.length;
    }
    const frameOffset = this.frames;
    this.frames += length;
    this.port.postMessage({ type: "pcm", frameOffset, frames: length, data: mono }, [mono.buffer]);
    return true;
  }
}
registerProcessor("cmp-pcm-capture", CmpPcmCaptureProcessor);
`;

function encodePcm24Wav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataBytes = samples.length * 3;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  writeText(0, "RIFF"); view.setUint32(4, 36 + dataBytes, true); writeText(8, "WAVE");
  writeText(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 3, true); view.setUint16(32, 3, true);
  view.setUint16(34, 24, true); writeText(36, "data"); view.setUint32(40, dataBytes, true);
  let offset = 44;
  for (const sample of samples) {
    const clamped = Math.max(-1, Math.min(1, sample));
    let value = Math.round(clamped < 0 ? clamped * 0x800000 : clamped * 0x7fffff);
    if (value < 0) value += 0x1000000;
    view.setUint8(offset++, value & 0xff);
    view.setUint8(offset++, (value >>> 8) & 0xff);
    view.setUint8(offset++, (value >>> 16) & 0xff);
  }
  return buffer;
}

export async function capturePcm24(
  inputDeviceId: string,
  durationSeconds: number,
  requestedSampleRateHz = 48000,
): Promise<PcmCaptureResult> {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || durationSeconds > 120) throw new Error("Thời lượng capture phải từ 0 đến 120 giây.");
  if (requestedSampleRateHz !== 48000) throw new Error("CMP profile hiện chỉ chấp nhận 48.000 Hz.");
  if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined") {
    throw new Error("Thiết bị không hỗ trợ AudioWorklet/getUserMedia; không thể chạy CMP PCM capture.");
  }
  const constraints: MediaStreamConstraints = {
    audio: {
      ...(inputDeviceId ? { deviceId: { exact: inputDeviceId } } : {}),
      channelCount: { ideal: 1 },
      sampleRate: { ideal: requestedSampleRateHz },
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
    video: false,
  };
  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  let context: AudioContext | undefined;
  let moduleUrl: string | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let node: AudioWorkletNode | undefined;
  try {
    const track = stream.getAudioTracks()[0];
    const settings = track?.getSettings();
    context = new AudioContext({ sampleRate: requestedSampleRateHz });
    await context.resume();
    if (context.state !== "running") throw new Error("AudioContext không chạy.");
    moduleUrl = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "text/javascript" }));
    await context.audioWorklet.addModule(moduleUrl);
    source = context.createMediaStreamSource(stream);
    node = new AudioWorkletNode(context, "cmp-pcm-capture", { numberOfInputs: 1, numberOfOutputs: 0, channelCountMode: "max" });
    const chunks: PcmFrameChunk[] = [];
    let frameCount = 0, peakAbs = 0, clippedSamples = 0, nonFiniteSamples = 0, dropoutFrames = 0;
    let resolveCapture: (() => void) | undefined;
    const completed = new Promise<void>(resolve => { resolveCapture = resolve; });
    node.port.onmessage = event => {
      const message = event.data as { type?: string; frameOffset?: number; frames?: number; data?: Float32Array };
      if (message.type === "pcm" && message.data) {
        const data = message.data;
        frameCount = Math.max(frameCount, (message.frameOffset ?? frameCount) + data.length);
        const copy = new Float32Array(data.length);
        for (let i = 0; i < data.length; i++) {
          const value = data[i];
          if (!Number.isFinite(value)) { nonFiniteSamples++; copy[i] = 0; continue; }
          const abs = Math.abs(value);
          if (abs > peakAbs) peakAbs = abs;
          if (abs >= 0.999999) clippedSamples++;
          copy[i] = value;
        }
        chunks.push({ frameOffset: message.frameOffset ?? Math.max(0, frameCount - data.length), data: copy });
      } else if (message.type === "stopped") {
        frameCount = Math.max(frameCount, message.frames ?? 0);
        resolveCapture?.();
      }
    };
    source.connect(node);
    await new Promise(resolve => window.setTimeout(resolve, durationSeconds * 1000));
    node.port.postMessage({ type: "stop" });
    await Promise.race([completed, new Promise(resolve => window.setTimeout(resolve, 500))]);
    const assembled = assemblePcmFrames(chunks, frameCount);
    dropoutFrames += assembled.dropoutFrames + assembled.overlapFrames;
    const samples = assembled.samples;
    if (!samples.length) throw new Error("AudioWorklet không nhận được frame PCM.");
    const actualRate = context.sampleRate;
    const trackRate = settings?.sampleRate;
    const nativeRateVerified = actualRate === requestedSampleRateHz && trackRate === requestedSampleRateHz;
    const device: CmpDeviceSnapshot = {
      inputDeviceId: track?.getSettings().deviceId || inputDeviceId,
      inputLabel: track?.label || "Microphone",
      requestedSampleRateHz,
      actualContextSampleRateHz: actualRate,
      trackSampleRateHz: trackRate,
      channelCount: settings?.channelCount ?? 1,
      echoCancellation: settings?.echoCancellation ?? null,
      noiseSuppression: settings?.noiseSuppression ?? null,
      autoGainControl: settings?.autoGainControl ?? null,
      pcmContainerBitDepth: 24,
      sourceAdcBitDepth: null,
      nativeRateVerified,
    };
    const reasons: string[] = [];
    if (!nativeRateVerified) reasons.push("E008_SAMPLE_FORMAT_MISMATCH");
    // Browser PCM is encoded as a 24-bit WAV container, but the source ADC precision is not exposed.
    reasons.push("E014_SOURCE_ADC_PRECISION_UNVERIFIED");
    if (clippedSamples > 0) reasons.push("E001_CLIPPING");
    if (nonFiniteSamples > 0 || dropoutFrames > 0) reasons.push("E013_CAPTURE_DROPOUT_OR_OVERRUN");
    const status = clippedSamples > 0 || nonFiniteSamples > 0 || dropoutFrames > 0 ? "REJECTED" : "WARNING";
    return {
      samples,
      wavBytes: encodePcm24Wav(samples, actualRate),
      device,
      quality: { clippedSamples, peakAbs, dropoutFrames, nonFiniteSamples, status, reasonCodes: reasons },
      durationSeconds: samples.length / actualRate,
    };
  } finally {
    source?.disconnect();
    node?.disconnect();
    stream.getTracks().forEach(track => track.stop());
    await context?.close().catch(() => undefined);
    if (moduleUrl) URL.revokeObjectURL(moduleUrl);
  }
}
