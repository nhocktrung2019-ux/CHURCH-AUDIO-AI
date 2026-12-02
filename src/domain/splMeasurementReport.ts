import type { AcousticMeasurement } from "./acoustics";

export type SplReportSummary = {
  totalRecords: number;
  eligiblePhysicalSplRecords: number;
  excludedOrEstimatedRecords: number;
  distinctSessions: number;
  distinctPositions: number;
};

/** CSV export preserves original units and provenance; it never converts dBFS. */
export function buildSplMeasurementCsv(records: readonly AcousticMeasurement[]): string {
  const columns = [
    "measurement_id", "project_id", "zone_id", "kind", "value", "unit",
    "quality", "eligible_physical_spl", "session_id", "captured_at",
    "measurement_position_id", "weighting", "sample_rate_hz", "channel_count",
    "integration_time_seconds", "calibration_method", "calibration_profile_id",
    "microphone_model", "reference_level_db_spl", "calibrated_at",
    "source_label", "operator_notes", "calibration_notes",
  ];
  const quote = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  };
  const rows = records.map((record) => {
    const provenance = record.provenance;
    const calibration = provenance?.calibration;
    const eligible =
      record.kind === "calibrated-spl" && record.unit === "dB_SPL" &&
      record.quality === "valid" && Number.isFinite(record.value) &&
      Boolean(calibration?.calibrationMethod && calibration.calibrationMethod !== "none");
    return [
      record.id, record.projectId, record.zoneId, record.kind, record.value, record.unit,
      record.quality, eligible ? "true" : "false", provenance?.sessionId,
      provenance?.capturedAt, provenance?.measurementPositionId, provenance?.weighting,
      provenance?.sampleRateHz, provenance?.channelCount, provenance?.integrationTimeSeconds,
      calibration?.calibrationMethod, calibration?.profileId, calibration?.microphoneModel,
      calibration?.referenceLevelDbSpl, calibration?.calibratedAt, provenance?.sourceLabel,
      provenance?.operatorNotes, calibration?.notes,
    ].map(quote).join(",");
  });
  return [columns.join(","), ...rows].join("\r\n");
}

export function summarizeSplMeasurementReport(records: readonly AcousticMeasurement[]): SplReportSummary {
  const eligible = records.filter((record) =>
    record.kind === "calibrated-spl" && record.unit === "dB_SPL" &&
    record.quality === "valid" && Number.isFinite(record.value) &&
    Boolean(record.provenance?.calibration?.calibrationMethod &&
      record.provenance.calibration.calibrationMethod !== "none"),
  );
  return {
    totalRecords: records.length,
    eligiblePhysicalSplRecords: eligible.length,
    excludedOrEstimatedRecords: records.length - eligible.length,
    distinctSessions: new Set(eligible.map((record) => record.provenance.sessionId)).size,
    distinctPositions: new Set(eligible.map((record) => record.provenance.measurementPositionId).filter(Boolean)).size,
  };
}
