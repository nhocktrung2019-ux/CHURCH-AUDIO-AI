import type { RoomPoint3D, ZoneSpeaker } from "./zoneDelayPlan.ts";
import { speedOfSoundAtTemperature } from "./zoneDelayPlan.ts";

export type ListeningPosition = {
  id: string;
  label: string;
  position: RoomPoint3D;
  weight?: number;
};

export type MultiPositionDelayInput = {
  zoneId: string;
  zoneName: string;
  speakers: ZoneSpeaker[];
  listeningPositions: ListeningPosition[];
  temperatureC: number;
};

export type MultiPositionSpeakerResult = {
  speakerId: string;
  speakerName: string;
  weightedMeanArrivalMs: number;
  minimumArrivalMs: number;
  maximumArrivalMs: number;
  advisoryDelayMs: number;
  residualMinimumMs: number;
  residualMaximumMs: number;
};

export type MultiPositionDelayPlan =
  | {
      valid: true;
      zoneId: string;
      zoneName: string;
      temperatureC: number;
      speedOfSoundMps: number;
      targetMeanArrivalMs: number;
      residualArrivalSpreadMs: number;
      speakers: MultiPositionSpeakerResult[];
      positionCount: number;
      status: "modeled-multi-position-advisory";
      note: string;
    }
  | { valid: false; reason: string };

function validPoint(point: RoomPoint3D): boolean {
  return !!point && Number.isFinite(point.x)
    && Number.isFinite(point.y) && Number.isFinite(point.z);
}

function distance3d(a: RoomPoint3D, b: RoomPoint3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * Aligns each speaker's weighted-mean geometric arrival across surveyed
 * listening positions. One fixed offset per speaker cannot remove spatial
 * arrival variation; the residual spread is reported rather than hidden.
 */
export function calculateMultiPositionDelayPlan(
  input: MultiPositionDelayInput,
): MultiPositionDelayPlan {
  if (!input || typeof input.zoneId !== "string" || !input.zoneId.trim()
    || typeof input.zoneName !== "string" || !input.zoneName.trim()) {
    return { valid: false, reason: "Thiếu mã hoặc tên vùng nghe." };
  }
  const speed = speedOfSoundAtTemperature(input.temperatureC);
  if (speed === null) {
    return { valid: false, reason: "Nhiệt độ phải nằm trong khoảng -20 đến 50 °C." };
  }
  if (!Array.isArray(input.speakers) || input.speakers.length < 1 || input.speakers.length > 32) {
    return { valid: false, reason: "Cần từ 1 đến 32 loa hợp lệ." };
  }
  if (!Array.isArray(input.listeningPositions)
    || input.listeningPositions.length < 1 || input.listeningPositions.length > 64) {
    return { valid: false, reason: "Cần từ 1 đến 64 vị trí nghe khảo sát." };
  }

  const speakerIds = new Set<string>();
  for (const speaker of input.speakers) {
    if (!speaker || typeof speaker.id !== "string" || !speaker.id.trim()
      || typeof speaker.name !== "string" || !speaker.name.trim()
      || !validPoint(speaker.position)) {
      return { valid: false, reason: "Thông tin hoặc tọa độ loa không hợp lệ." };
    }
    if (speakerIds.has(speaker.id)) {
      return { valid: false, reason: "Mã loa bị trùng." };
    }
    speakerIds.add(speaker.id);
  }

  const positionIds = new Set<string>();
  for (const position of input.listeningPositions) {
    const weight = position?.weight ?? 1;
    if (!position || typeof position.id !== "string" || !position.id.trim()
      || typeof position.label !== "string" || !position.label.trim()
      || !validPoint(position.position) || !Number.isFinite(weight) || weight <= 0) {
      return { valid: false, reason: "Vị trí nghe hoặc trọng số phải hợp lệ; trọng số phải lớn hơn 0." };
    }
    if (positionIds.has(position.id)) {
      return { valid: false, reason: "Mã vị trí nghe bị trùng." };
    }
    positionIds.add(position.id);
  }

  const totalWeight = input.listeningPositions.reduce(
    (sum, position) => sum + (position.weight ?? 1), 0,
  );
  if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
    return { valid: false, reason: "Tổng trọng số vị trí nghe không hợp lệ." };
  }

  const raw = input.speakers.map((speaker) => {
    const arrivals = input.listeningPositions.map((position) => ({
      positionId: position.id,
      weight: position.weight ?? 1,
      arrivalMs: distance3d(speaker.position, position.position) / speed * 1000,
    }));
    const weightedMeanArrivalMs = arrivals.reduce(
      (sum, item) => sum + item.arrivalMs * item.weight, 0,
    ) / totalWeight;
    return {
      speaker,
      arrivals,
      weightedMeanArrivalMs,
      minimumArrivalMs: Math.min(...arrivals.map((item) => item.arrivalMs)),
      maximumArrivalMs: Math.max(...arrivals.map((item) => item.arrivalMs)),
    };
  });

  const targetMeanArrivalMs = Math.max(...raw.map((item) => item.weightedMeanArrivalMs));
  const speakers = raw.map((item) => {
    const advisoryDelayMs = Math.max(0, targetMeanArrivalMs - item.weightedMeanArrivalMs);
    const residual = item.arrivals.map((arrival) => arrival.arrivalMs + advisoryDelayMs);
    return {
      speakerId: item.speaker.id,
      speakerName: item.speaker.name,
      weightedMeanArrivalMs: Number(item.weightedMeanArrivalMs.toFixed(3)),
      minimumArrivalMs: Number(item.minimumArrivalMs.toFixed(3)),
      maximumArrivalMs: Number(item.maximumArrivalMs.toFixed(3)),
      advisoryDelayMs: Number(advisoryDelayMs.toFixed(3)),
      residualMinimumMs: Number(Math.min(...residual).toFixed(3)),
      residualMaximumMs: Number(Math.max(...residual).toFixed(3)),
    };
  });

  const residualMinimumMs = Math.min(...speakers.map((item) => item.residualMinimumMs));
  const residualMaximumMs = Math.max(...speakers.map((item) => item.residualMaximumMs));
  return {
    valid: true,
    zoneId: input.zoneId,
    zoneName: input.zoneName,
    temperatureC: input.temperatureC,
    speedOfSoundMps: Number(speed.toFixed(3)),
    targetMeanArrivalMs: Number(targetMeanArrivalMs.toFixed(3)),
    residualArrivalSpreadMs: Number((residualMaximumMs - residualMinimumMs).toFixed(3)),
    speakers,
    positionCount: input.listeningPositions.length,
    status: "modeled-multi-position-advisory",
    note: "Delay tham khảo căn theo thời gian đến trung bình có trọng số tại các vị trí khảo sát. Một Delay cố định không thể loại bỏ biến thiên giữa các ghế; chưa tính latency DSP/I/O, crossover, pha, phản xạ hoặc đáp tuyến loa. Phải đo và nghe kiểm chứng; không tự ghi vào DSP.",
  };
}
