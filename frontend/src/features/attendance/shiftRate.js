const dayNames = { weekday: 'Ngày thường', weekend: 'Cuối tuần', holiday: 'Ngày lễ' };
const rateNames = { 100: 'Mức thường', 150: 'Ngày thường', 200: 'Ngày nghỉ hằng tuần', 300: 'Ngày lễ, Tết' };

export function shiftRate(row) {
  const value = Number(row.rate);
  const percent = Number.isFinite(value) && value > 0 ? Math.round(value * 10000) / 100 : null;
  const day = dayNames[row.otLevel] || rateNames[percent];
  const type = row.shiftType === 'ctv' ? 'Cộng tác viên' : row.shiftType === 'ot' ? 'Tăng ca' : 'Ca khác';
  return { type, day, percent, mismatch: percent !== null && Number(row.otLevel) > 0 && Number(row.otLevel) !== percent };
}
