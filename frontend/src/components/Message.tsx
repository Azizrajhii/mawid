/** A phone number (8 to 18 digits and spaces) or a price. Inside Arabic these would otherwise be drawn in pieces, in the wrong order. */
const LTR = /((?<!\d)\+?\d[\d ]{6,16}\d(?!\d)|\(\d+ TND\)|\d+ TND)/

/** The text of a chat message, unchanged. Only its phone numbers and prices are kept left to right and on one line. */
export const Message = ({ text }: { text: string }) =>
  text.split(LTR).map((part, i) => (i % 2 ? <bdi key={i} dir="ltr" className="whitespace-nowrap">{part}</bdi> : part))
