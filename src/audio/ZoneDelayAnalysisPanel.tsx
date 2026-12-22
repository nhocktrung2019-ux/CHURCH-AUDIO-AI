import { useEffect, useMemo, useState } from "react";
import type { MeasurementPosition } from "./measurementPositions";
import type { WebGLDelayVector } from "./ChurchSceneWebGL";
import { calculateMultiPositionDelayPlan } from "./multiPositionDelayPlan";
import { buildZoneDelayVectors } from "./buildZoneDelayVectors";

type SpeakerInput = {
  id: number;
  name: string;
  zone: string;
  x: number;
  y: number;
  z: number;
};

type Props = {
  speakers: SpeakerInput[];
  positions: MeasurementPosition[];
  onVectorsChange: (vectors: WebGLDelayVector[]) => void;
};

export default function ZoneDelayAnalysisPanel({ speakers, positions, onVectorsChange }: Props) {
  const zones = useMemo(
    () => Array.from(new Set(positions.map((position) => position.zoneId))).sort(),
    [positions],
  );
  const [zoneId, setZoneId] = useState("");
  const [selectedPositionIds, setSelectedPositionIds] = useState<string[]>([]);
  const [selectedSpeakerIds, setSelectedSpeakerIds] = useState<number[]>([]);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [temperatureC, setTemperatureC] = useState(25);

  useEffect(() => {
    if (!zoneId && zones.length > 0) setZoneId(zones[0]);
    if (zoneId && !zones.includes(zoneId)) setZoneId(zones[0] ?? "");
  }, [zoneId, zones]);

  useEffect(() => {
    setSelectedPositionIds(positions.filter((item) => item.zoneId === zoneId).map((item) => item.id));
  }, [zoneId, positions]);

  useEffect(() => {
    setSelectedSpeakerIds(speakers.map((speaker) => speaker.id));
  }, [speakers]);

  const zonePositions = useMemo(
    () => positions.filter((position) => position.zoneId === zoneId),
    [positions, zoneId],
  );
  const selectedPositions = useMemo(
    () => zonePositions
      .filter((position) => selectedPositionIds.includes(position.id))
      .map((position) => ({
        id: position.id,
        label: position.label,
        position: { x: position.xM, y: position.yM, z: position.zM },
        weight: weights[position.id] ?? 1,
      })),
    [zonePositions, selectedPositionIds, weights],
  );
  const selectedSpeakers = useMemo(
    () => speakers.filter((speaker) => selectedSpeakerIds.includes(speaker.id)),
    [speakers, selectedSpeakerIds],
  );

  const plan = useMemo(() => {
    if (selectedPositions.length === 0 || selectedSpeakers.length === 0) return null;
    return calculateMultiPositionDelayPlan({
      zoneId,
      zoneName: zoneId,
      temperatureC,
      speakers: selectedSpeakers.map((speaker) => ({
        id: String(speaker.id),
        name: speaker.name,
        position: { x: speaker.x, y: speaker.y, z: speaker.z },
      })),
      listeningPositions: selectedPositions,
    });
  }, [zoneId, temperatureC, selectedPositions, selectedSpeakers]);

  const vectors = useMemo(
    () => plan?.valid
      ? buildZoneDelayVectors(selectedSpeakers, zonePositions.filter((position) => selectedPositionIds.includes(position.id)), plan)
      : [],
    [plan, selectedSpeakers, zonePositions, selectedPositionIds],
  );

  useEffect(() => {
    onVectorsChange(vectors);
  }, [vectors, onVectorsChange]);

  const togglePosition = (id: string, checked: boolean) => {
    setSelectedPositionIds((current) => checked ? [...current, id] : current.filter((item) => item !== id));
  };
  const toggleSpeaker = (id: number, checked: boolean) => {
    setSelectedSpeakerIds((current) => checked ? [...current, id] : current.filter((item) => item !== id));
  };

  return (
    <section className="panel room-reference" aria-labelledby="zone-delay-title">
      <div className="heading">
        <h2 id="zone-delay-title">V0.39–V0.41 · Phân tích Delay đa vị trí và đường truyền 3D</h2>
        <span>{plan?.valid ? "MÔ HÌNH THAM KHẢO" : "CHỜ DỮ LIỆU"}</span>
      </div>
      <p className="muted">
        Chọn vùng, loa và các vị trí nghe đã khảo sát. Đường trong mô hình 3D biểu diễn khoảng cách hình học từ loa đến điểm nghe; không phải tia phản xạ hoặc phép đo impulse response.
      </p>

      {positions.length === 0 ? (
        <p className="warning">Chưa có vị trí nghe. Hãy đăng ký tọa độ X/Y/Z trong quy trình đo trước khi phân tích Delay đa vị trí.</p>
      ) : (
        <>
          <div className="room-dimensions">
            <label>VÙNG NGHE
              <select value={zoneId} onChange={(event) => setZoneId(event.target.value)}>
                {zones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
              </select>
            </label>
            <label>NHIỆT ĐỘ KHÔNG KHÍ (°C)
              <input type="number" min="-20" max="50" step="0.5" value={temperatureC} onChange={(event) => setTemperatureC(Number(event.target.value))}/>
            </label>
          </div>

          <div className="form-grid">
            <div>
              <b>VỊ TRÍ NGHE ĐƯỢC CHỌN</b>
              {zonePositions.map((position) => (
                <label key={position.id} className="inline-choice">
                  <input type="checkbox" checked={selectedPositionIds.includes(position.id)} onChange={(event) => togglePosition(position.id, event.target.checked)}/>
                  {position.label} · X {position.xM.toFixed(1)} / Y {position.yM.toFixed(1)} / Z {position.zM.toFixed(1)} m
                  <input aria-label={"Trọng số " + position.label} type="number" min="0.1" max="10" step="0.1" value={weights[position.id] ?? 1} onChange={(event) => setWeights((current) => ({ ...current, [position.id]: Number(event.target.value) }))}/>
                </label>
              ))}
            </div>
            <div>
              <b>LOA THAM GIA TÍNH TOÁN</b>
              {speakers.map((speaker) => (
                <label key={speaker.id} className="inline-choice">
                  <input type="checkbox" checked={selectedSpeakerIds.includes(speaker.id)} onChange={(event) => toggleSpeaker(speaker.id, event.target.checked)}/>
                  {speaker.name} · {speaker.zone}
                </label>
              ))}
            </div>
          </div>

          {plan === null ? (
            <p className="warning">Cần chọn ít nhất một loa và một vị trí nghe.</p>
          ) : !plan.valid ? (
            <p className="warning">{plan.reason}</p>
          ) : (
            <>
              <div className="heatmap-stats">
                <span>Số vị trí <b>{plan.positionCount}</b></span>
                <span>Tốc độ âm thanh <b>{plan.speedOfSoundMps.toFixed(2)} m/s</b></span>
                <span>Độ phân tán thời gian còn lại <b>{plan.residualArrivalSpreadMs.toFixed(2)} ms</b></span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Loa</th><th>Thời gian đến TB</th><th>Khoảng đến</th><th>Delay khuyến nghị</th></tr></thead>
                  <tbody>
                    {plan.speakers.map((item) => (
                      <tr key={item.speakerId}>
                        <td>{item.speakerName}</td>
                        <td>{item.weightedMeanArrivalMs.toFixed(2)} ms</td>
                        <td>{item.minimumArrivalMs.toFixed(2)}–{item.maximumArrivalMs.toFixed(2)} ms</td>
                        <td><b>{item.advisoryDelayMs.toFixed(2)} ms</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="warning">{plan.note}</p>
              <p className="muted">Đường truyền hình học đang hiển thị trong Church 3D. Đổi vị trí loa, điểm nghe hoặc trọng số để cập nhật đường và bảng tính.</p>
            </>
          )}
        </>
      )}
    </section>
  );
}
