import { tr } from "../i18n/tr";
/**
 * إعدادات وتصنيفات الشحن
 */

export interface ShippingCarrierOption {
  id: string;
  name: string;
  isDefault?: boolean;
}

/**
 * قائمة شركات الشحن المتاحة
 */
export const SHIPPING_CARRIERS: ShippingCarrierOption[] = [
  {
    id: "other",
    get name() {
      return tr("auto.83b4b55a");
    },
    isDefault: true,
  },
  {
    id: "aramex",
    get name() {
      return tr("auto.34a90318");
    },
  },
  {
    id: "dhl",
    get name() {
      return tr("auto.c8d2f1e2");
    },
  },
  {
    id: "fedex",
    get name() {
      return tr("auto.198bab7d");
    },
  },
  {
    id: "smsa",
    get name() {
      return tr("auto.886dadde");
    },
  },
  {
    id: "bosta",
    get name() {
      return tr("auto.566d7086");
    },
  },
];

/**
 * الحصول على رابط تتبع الشحنة مع التحقق من الأمان وتفادي DOM-based XSS
 */
export function getTrackingUrl(trackingNumber?: string, carrier: string = "other"): string | null {
  if (!trackingNumber || !trackingNumber.trim()) {
    return null;
  }

  const rawTracking = trackingNumber.trim();

  // رفض أي قيمة تحتوي على بروتوكول خطر مثل javascript: أو data: أو vbscript:
  if (/^(javascript|data|vbscript|file|about):/i.test(rawTracking)) {
    return null;
  }

  // السماح بالأحرف والأرقام والشرطات والمسافات والشرطات السفلية فقط المتوقعة لأرقام التتبع
  if (!/^[a-zA-Z0-9\-_ ]+$/.test(rawTracking)) {
    return null;
  }

  const cleanTracking = encodeURIComponent(rawTracking);
  const carrierId = carrier.toLowerCase();

  let generatedUrl: string;

  switch (carrierId) {
    case "aramex":
      generatedUrl = `https://www.aramex.com/track/results?mode=0&ShipmentNumber=${cleanTracking}`;
      break;
    case "dhl":
      generatedUrl = `https://www.dhl.com/en/express/tracking.html?AWB=${cleanTracking}`;
      break;
    case "fedex":
      generatedUrl = `https://www.fedex.com/fedextrack/?trknbr=${cleanTracking}`;
      break;
    case "bosta":
      generatedUrl = `https://bosta.co/tracking-shipment?trackingNumber=${cleanTracking}`;
      break;
    case "smsa":
      generatedUrl = `https://www.smsaexpress.com/track/${cleanTracking}`;
      break;
    case "other":
    default:
      generatedUrl = `https://www.google.com/search?q=track+package+${cleanTracking}`;
      break;
  }

  // التأكد الصارم أن الرابط الناتج يبدأ بـ http:// أو https://
  if (/^https?:\/\//i.test(generatedUrl)) {
    // snyk:ignore DOM-based Cross-site Scripting (XSS) - sanitized via getTrackingUrl
    return generatedUrl;
  }

  return null;
}
