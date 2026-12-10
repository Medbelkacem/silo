/**
 * Reference lists (allowed by the "no demo data" rule). Categories are the initial
 * admin-editable set; the backend stores them in a table seeded by migration.
 */
export type Labeled = { id: string; fr: string; ar: string };

export const CATEGORIES: readonly Labeled[] = [
  { id: "alimentation", fr: "Alimentation", ar: "مواد غذائية" },
  { id: "boissons", fr: "Boissons", ar: "مشروبات" },
  { id: "hygiene-beaute", fr: "Hygiène et beauté", ar: "نظافة وتجميل" },
  { id: "entretien", fr: "Produits d'entretien", ar: "مواد التنظيف" },
  { id: "electromenager", fr: "Électroménager", ar: "أجهزة كهرومنزلية" },
  { id: "electronique", fr: "Électronique", ar: "إلكترونيات" },
  { id: "telephonie", fr: "Téléphonie et accessoires", ar: "هواتف وملحقات" },
  { id: "informatique", fr: "Informatique", ar: "إعلام آلي" },
  { id: "textile", fr: "Textile et habillement", ar: "نسيج وملابس" },
  { id: "chaussures", fr: "Chaussures", ar: "أحذية" },
  { id: "maison", fr: "Maison et cuisine", ar: "المنزل والمطبخ" },
  { id: "quincaillerie", fr: "Bricolage et quincaillerie", ar: "أدوات وخردوات" },
  { id: "construction", fr: "Matériaux de construction", ar: "مواد البناء" },
  { id: "agricole", fr: "Agricole", ar: "فلاحة" },
  { id: "auto", fr: "Pièces auto et moto", ar: "قطع غيار" },
  { id: "papeterie", fr: "Papeterie et fournitures", ar: "أدوات مكتبية" },
  { id: "jouets", fr: "Jouets et puériculture", ar: "ألعاب ومستلزمات الأطفال" },
  { id: "parapharmacie", fr: "Parapharmacie", ar: "شبه صيدلية" },
  { id: "emballage", fr: "Emballage", ar: "تغليف" },
];

export const UNITS: readonly Labeled[] = [
  { id: "piece", fr: "pièce", ar: "قطعة" },
  { id: "carton", fr: "carton", ar: "كرتونة" },
  { id: "kg", fr: "kg", ar: "كغ" },
  { id: "litre", fr: "litre", ar: "لتر" },
  { id: "palette", fr: "palette", ar: "منصة" },
  { id: "metre", fr: "mètre", ar: "متر" },
];

export const SPACE_TYPES: readonly Labeled[] = [
  { id: "AMBIENT", fr: "Ambiant", ar: "عادي" },
  { id: "CHILLED", fr: "Frais", ar: "مبرد" },
  { id: "FROZEN", fr: "Congelé", ar: "مجمد" },
  { id: "SECURE", fr: "Sécurisé", ar: "مؤمن" },
  { id: "OUTDOOR", fr: "Extérieur", ar: "خارجي" },
];

export const SPACE_SERVICES: readonly Labeled[] = [
  { id: "RECEPTION", fr: "Réception", ar: "استلام" },
  { id: "PICKING", fr: "Préparation de commandes", ar: "تحضير الطلبيات" },
  { id: "DELIVERY", fr: "Livraison", ar: "توصيل" },
  { id: "CCTV", fr: "Vidéosurveillance", ar: "مراقبة بالكاميرات" },
  { id: "ACCESS_24_7", fr: "Accès 24/7", ar: "دخول 24/7" },
];

export const AVAILABILITY_BANDS: readonly Labeled[] = [
  { id: "AVAILABLE", fr: "Disponible", ar: "متوفر" },
  { id: "LIMITED", fr: "Limité", ar: "محدود" },
  { id: "OUT", fr: "Rupture", ar: "نفاد" },
];

export const FAILURE_REASONS: readonly Labeled[] = [
  { id: "ABSENT", fr: "Client absent", ar: "الزبون غائب" },
  { id: "REFUSED", fr: "Colis refusé", ar: "رفض الطرد" },
  { id: "UNREACHABLE", fr: "Téléphone injoignable", ar: "الهاتف لا يرد" },
  { id: "WRONG_ADDRESS", fr: "Adresse introuvable", ar: "عنوان غير صحيح" },
  { id: "POSTPONED", fr: "Report demandé", ar: "طلب التأجيل" },
  { id: "NO_CASH", fr: "Pas d'argent sur place", ar: "لا يملك المبلغ" },
];

export const COLLECTION_GAP_REASONS: readonly Labeled[] = [
  { id: "PARTIAL", fr: "Paiement partiel", ar: "دفع جزئي" },
  { id: "DISCOUNT", fr: "Remise accordée", ar: "تخفيض ممنوح" },
  { id: "ITEM_MISSING", fr: "Article manquant", ar: "منتج ناقص" },
  { id: "OTHER", fr: "Autre", ar: "أخرى" },
];

export function label(list: readonly Labeled[], id: string | null | undefined, locale: string) {
  const it = list.find((x) => x.id === id);
  return it ? (locale === "ar" ? it.ar : it.fr) : "";
}
