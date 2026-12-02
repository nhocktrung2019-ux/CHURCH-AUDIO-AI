import type { AcousticMeasurement } from "./acoustics";

export type CoveragePosition = {
  id: string;
  xM: number;
  yM: number;
};

export type MeasurementCoverageCell = {
  id: string;
  row: number;
  column: number;
  registeredPositionCount: number;
  measuredPositionCount: number;
  status: "unregistered" | "registered-unmeasured" | "measured";
};

export type MeasurementCoverage = {
  columns: number;
  rows: number;
  totalCells: number;
  registeredCells: number;
  measuredCells: number;
  coveragePercent: number;
  registeredPositions: number;
  measuredPositions: number;
  outsideRoomPositions: number;
  cells: MeasurementCoverageCell[];
};

/**
 * Counts spatial grid cells containing at least one registered position and,
 * separately, at least one valid calibrated physical SPL reading linked to
 * that position. It reports coverage only; it does not interpolate SPL.
 */
export function buildMeasurementCoverage(
  positions: readonly CoveragePosition[],
  measurements: readonly AcousticMeasurement[],
  room: { lengthM: number; widthM: number },
  resolution: { columns?: number; rows?: number } = {},
): MeasurementCoverage {
  const columns = resolution.columns ?? 9;
  const rows = resolution.rows ?? 7;
  if (!Number.isInteger(columns) || columns < 1 || columns > 100) {
    throw new RangeError("columns must be an integer from 1 to 100.");
  }
  if (!Number.isInteger(rows) || rows < 1 || rows > 100) {
    throw new RangeError("rows must be an integer from 1 to 100.");
  }
  if (!Number.isFinite(room.lengthM) || room.lengthM <= 0 ||
      !Number.isFinite(room.widthM) || room.widthM <= 0) {
    throw new RangeError("Room dimensions must be positive finite numbers.");
  }

  const measuredPositionIds = new Set(
    measurements.flatMap((record) => {
      const calibration = record.provenance?.calibration;
      const positionId = record.provenance?.measurementPositionId;
      const eligible =
        record.kind === "calibrated-spl" &&
        record.unit === "dB_SPL" &&
        record.quality === "valid" &&
        Number.isFinite(record.value) &&
        Boolean(calibration?.calibrationMethod) &&
        calibration?.calibrationMethod !== "none" &&
        Boolean(positionId);
      return eligible && positionId ? [positionId] : [];
    }),
  );

  const registeredByCell = new Map<string, Set<string>>();
  const measuredByCell = new Map<string, Set<string>>();
  let outsideRoomPositions = 0;
  let registeredPositions = 0;
  let measuredPositions = 0;

  for (const position of positions) {
    if (!position.id.trim() || !Number.isFinite(position.xM) || !Number.isFinite(position.yM) ||
        position.xM < 0 || position.yM < 0 ||
        position.xM > room.lengthM || position.yM > room.widthM) {
      outsideRoomPositions += 1;
      continue;
    }
    registeredPositions += 1;
    const column = Math.min(columns - 1, Math.floor(position.xM / room.lengthM * columns));
    const row = Math.min(rows - 1, Math.floor(position.yM / room.widthM * rows));
    const cellId = row + ":" + column;
    if (!registeredByCell.has(cellId)) registeredByCell.set(cellId, new Set());
    registeredByCell.get(cellId)!.add(position.id);
    if (measuredPositionIds.has(position.id)) {
      measuredPositions += 1;
      if (!measuredByCell.has(cellId)) measuredByCell.set(cellId, new Set());
      measuredByCell.get(cellId)!.add(position.id);
    }
  }

  const cells = Array.from({ length: rows * columns }, (_, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const id = row + ":" + column;
    const registeredPositionCount = registeredByCell.get(id)?.size ?? 0;
    const measuredPositionCount = measuredByCell.get(id)?.size ?? 0;
    return {
      id, row, column, registeredPositionCount, measuredPositionCount,
      status: measuredPositionCount > 0
        ? "measured" as const
        : registeredPositionCount > 0
          ? "registered-unmeasured" as const
          : "unregistered" as const,
    };
  });
  const registeredCells = cells.filter((cell) => cell.registeredPositionCount > 0).length;
  const measuredCells = cells.filter((cell) => cell.measuredPositionCount > 0).length;
  return {
    columns, rows, totalCells: cells.length, registeredCells, measuredCells,
    coveragePercent: cells.length ? measuredCells / cells.length * 100 : 0,
    registeredPositions, measuredPositions, outsideRoomPositions, cells,
  };
}
