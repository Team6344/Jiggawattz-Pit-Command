// SPDX-License-Identifier: GPL-3.0-only
// Native numeric controls still allow exponent/sign keystrokes. Keep the
// decimal keypad and prevent non-decimal edits; measuredVoltage validates
// the actual saved value separately.
export function installVoltageInputGuard(root, selector) {
  const isVoltageInput=target=>target.matches?.(selector);
  root.addEventListener("keydown",event=>{
    if(isVoltageInput(event.target)&&/^[eE+-]$/.test(event.key))event.preventDefault();
  });
  root.addEventListener("beforeinput",event=>{
    if(isVoltageInput(event.target)&&event.inputType?.startsWith("insert")&&event.data!=null&&!/^\d*(?:\.\d*)?$/.test(event.data))event.preventDefault();
  });
  root.addEventListener("paste",event=>{
    if(isVoltageInput(event.target)&&!/^\d*(?:\.\d*)?$/.test(event.clipboardData?.getData("text")||""))event.preventDefault();
  });
}
