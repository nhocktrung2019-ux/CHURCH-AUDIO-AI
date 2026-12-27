export type RoomPoint3D = { x: number; y: number; z: number };
export type ZoneSpeaker = { id: string; name: string; position: RoomPoint3D };
export type ZoneDelayInput = {
  zoneId: string;
  zoneName: string;
  listeningPoint: RoomPoint3D;
  speakers: ZoneSpeaker[];
  temperatureC: number;
};
export type SpeakerDelayResult = {
  speakerId: string;
  speakerName: string;
  distanceM: number;
  arrivalMs: number;
  delayMs: number;
};
export type ZoneDelayPlan =
  | {
      valid: true;
      zoneId: string;
      zoneName: string;
      temperatureC: number;
      speedOfSoundMps: number;
      targetArrivalMs: number;
      speakers: SpeakerDelayResult[];
      status: "modeled-advisory";
      note: string;
    }
  | { valid: false; reason: string };

/** Approximation for dry air: c = 331.3 + 0.606*T (°C). */
export function speedOfSoundAtTemperature(temperatureC: number): number | null {
  if (!Number.isFinite(temperatureC) || temperatureC < -20 || temperatureC > 50) return null;
  return 331.3 + 0.606 * temperatureC;
}

function validPoint(point: RoomPoint3D): boolean {
  return !!point
    && Number.isFinite(point.x)
    && Number.isFinite(point.y)
    && Number.isFinite(point.z);
}

function distance3d(a: RoomPoint3D, b: RoomPoint3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * Calculates non-negative advisory delay offsets for speakers serving one zone.
 * The latest geometric arrival is the target; earlier arrivals receive delay.
 * This is a geometry model, not an acoustic measurement or DSP instruction.
 */
export function calculateZoneDelayPlan(input: ZoneDelayInput): ZoneDelayPlan {
  if (!input || typeof input.zoneId !== "string" || !input.zoneId.trim()
    || typeof input.zoneName !== "string" || !input.zoneName.trim()) {
    return { valid: false, reason: "Thiếu mã hoặc tên vùng nghe." };
  }
  if (!validPoint(input.listeningPoint)) {
    return { valid: false, reason: "Tọa độ vị trí nghe phải là số hữu hạn X/Y/Z (m)." };
  }
  const speed = speedOfSoundAtTemperature(input.temperatureC);
  if (speed === null) {
    return { valid: false, reason: "Nhiệt độ phải nằm trong khoảng -20 đến 50 °C." };
  }
  if (!Array.isArray(input.speakers) || input.speakers.length < 1) {
    return { valid: false, reason: "Vùng nghe cần ít nhất một loa có tọa độ." };
  }
  const ids = new Set<string>();
  for (const speaker of input.speakers) {
    if (!speaker || typeof speaker.id !== "string" || !speaker.id.trim()
      || typeof speaker.name !== "string" || !speaker.name.trim()) {
      return { valid: false, reason: "Mỗi loa phải có mã và tên hợp lệ." };
    }
    if (ids.has(speaker.id)) return { valid: false, reason: "Mã loa bị trùng trong cùng vùng nghe." };
    ids.add(speaker.id);
    if (!validPoint(speaker.position)) {
      return { valid: false, reason: `Tọa độ loa ${speaker.name} không hợp lệ.` };
    }
  }

  const arrivals = input.speakers.map((speaker) => {
    const distanceM = distance3d(speaker.position, input.listeningPoint);
    return { speaker, distanceM, arrivalMs: distanceM / speed * 1000 };
  });
  const targetArrivalMs = Math.max(...arrivals.map((item) => item.arrivalMs));
  const speakers = arrivals.map(({ speaker, distanceM, arrivalMs }) => ({
    speakerId: speaker.id,
    speakerName: speaker.name,
    distanceM: Number(distanceM.toFixed(3)),
    arrivalMs: Number(arrivalMs.toFixed(3)),
    delayMs: Number(Math.max(0, targetArrivalMs - arrivalMs).toFixed(3)),
  }));

  return {
    valid: true,
    zoneId: input.zoneId,
    zoneName: input.zoneName,
    temperatureC: input.temperatureC,
    speedOfSoundMps: Number(speed.toFixed(3)),
    targetArrivalMs: Number(targetArrivalMs.toFixed(3)),
    speakers,
    status: "modeled-advisory",
    note: "Delay hình học tham khảo tại một điểm nghe; chưa tính latency DSP, crossover, phản xạ phòng hoặc pha. Phải đo và nghe kiểm chứng tại hiện trường; không tự ghi vào DSP.",
  };
}
