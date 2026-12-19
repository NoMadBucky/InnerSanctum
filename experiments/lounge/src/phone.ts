// This is a layout preference, never a proximity or membership check.
const touchPhone = '(max-width: 1000px) and (max-height: 540px) and (any-pointer: coarse)'
export const phone = matchMedia(`(max-width: 730px), ${touchPhone}`)
export const landscapePhone = matchMedia(`${touchPhone} and (orientation: landscape)`)
