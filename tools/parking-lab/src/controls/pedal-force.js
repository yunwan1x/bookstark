// Deliberate training input presets, not pressure read from a phone screen.
// Old/invalid saved values keep full control. A preset cannot press a pedal.
export function pedalPercent(value){
  return Number.isInteger(value)&&value>=25&&value<=100?value:100
}
export function pedalPresets(cfg){
  return {gasPercent:pedalPercent(cfg.gasPercent),brakePercent:pedalPercent(cfg.brakePercent)}
}
const demand=(down,percent)=>down?(percent===100?true:percent/100):false
export function practicePedals(cfg,gasDown,brakeDown){
  const {gasPercent,brakePercent}=pedalPresets(cfg)
  return {gas:demand(gasDown&&!brakeDown,gasPercent),braking:demand(brakeDown,brakePercent)}
}
