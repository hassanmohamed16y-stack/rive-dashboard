/**
 * Plain WhatsApp links (wa.me): open a chat with the customer from the admin's own
 * WhatsApp. No WhatsApp Business API needed.
 */

/** Egyptian mobile in any format → international digits (20XXXXXXXXXX), or null. */
export function toWhatsAppNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("20") && digits.length === 12) return digits;
  if (digits.startsWith("0") && digits.length === 11) return `2${digits}`;
  if (digits.length === 10 && digits.startsWith("1")) return `20${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

export function whatsAppLink(phone: string | null | undefined, text?: string): string | null {
  const number = toWhatsAppNumber(phone);
  if (!number) return null;
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
