/** All common stored forms for the same Indian mobile (OTP cleanup + search). */
export function phoneLookupVariants(phone: string): string[] {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  const set = new Set<string>([trimmed]);
  if (digits.length >= 10) {
    const local10 = digits.slice(-10);
    set.add(local10);
    set.add(`+91${local10}`);
    set.add(`+91 ${local10}`);
  }
  return [...set];
}

/** Build ilike OR fragments for phone + name search (Users / Models admin lists). */
export function buildPhoneSearchTerms(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const terms = new Set<string>();
  terms.add(`%${trimmed}%`);
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length >= 10) {
    const last10 = digits.slice(-10);
    terms.add(`%${last10}%`);
    terms.add(`%+91${last10}%`);
    terms.add(`%91${last10}%`);
  }
  return [...terms];
}