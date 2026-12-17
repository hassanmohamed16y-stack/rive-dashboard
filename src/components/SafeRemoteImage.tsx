import type { ComponentPropsWithoutRef } from "react";
import { safeHttpUrl } from "../utils/urlUtils";

/**
 * P2d-11: images whose address comes from a customer or the API. Only http(s) addresses are rendered, and the
 * browser does not send the admin page address as a referrer (no tracking-pixel leak of staff browsing).
 */
export default function SafeRemoteImage({
  src,
  alt = "",
  ...rest
}: Omit<ComponentPropsWithoutRef<"img">, "src"> & { src?: string | null }) {
  const safe = safeHttpUrl(src);
  if (!safe) return null;
  return <img src={safe} alt={alt} referrerPolicy="no-referrer" loading="lazy" {...rest} />;
}
