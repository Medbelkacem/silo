/**
 * Reference lists (allowed by the "no demo data" rule). Categories are the initial
 * admin-editable set; the backend stores them in a table seeded by migration.
 */
export type Labeled = { id: string; fr: string; ar: string; en?: string };

export const CATEGORIES: readonly Labeled[] = [
  { id: "alimentation", fr: "Alimentation", ar: "مواد غذائية", en: "Food" },
  { id: "boissons", fr: "Boissons", ar: "مشروبات", en: "Beverages" },
  { id: "hygiene-beaute", fr: "Hygiène et beauté", ar: "نظافة وتجميل", en: "Hygiene and beauty" },
  { id: "entretien", fr: "Produits d'entretien", ar: "مواد التنظيف", en: "Cleaning products" },
  { id: "electromenager", fr: "Électroménager", ar: "أجهزة كهرومنزلية", en: "Home appliances" },
  { id: "electronique", fr: "Électronique", ar: "إلكترونيات", en: "Electronics" },
  { id: "telephonie", fr: "Téléphonie et accessoires", ar: "هواتف وملحقات", en: "Phones and accessories" },
  { id: "informatique", fr: "Informatique", ar: "إعلام آلي", en: "Computers" },
  { id: "textile", fr: "Textile et habillement", ar: "نسيج وملابس", en: "Textile and clothing" },
  { id: "chaussures", fr: "Chaussures", ar: "أحذية", en: "Shoes" },
  { id: "maison", fr: "Maison et cuisine", ar: "المنزل والمطبخ", en: "Home and kitchen" },
  { id: "quincaillerie", fr: "Bricolage et quincaillerie", ar: "أدوات وخردوات", en: "DIY and hardware" },
  { id: "construction", fr: "Matériaux de construction", ar: "مواد البناء", en: "Building materials" },
  { id: "agricole", fr: "Agricole", ar: "فلاحة", en: "Agriculture" },
  { id: "auto", fr: "Pièces auto et moto", ar: "قطع غيار", en: "Car and motorbike parts" },
  { id: "papeterie", fr: "Papeterie et fournitures", ar: "أدوات مكتبية", en: "Stationery and supplies" },
  { id: "jouets", fr: "Jouets et puériculture", ar: "ألعاب ومستلزمات الأطفال", en: "Toys and childcare" },
  { id: "parapharmacie", fr: "Parapharmacie", ar: "شبه صيدلية", en: "Parapharmacy" },
  { id: "emballage", fr: "Emballage", ar: "تغليف", en: "Packaging" },
];

export const UNITS: readonly Labeled[] = [
  { id: "piece", fr: "pièce", ar: "قطعة", en: "piece" },
  { id: "carton", fr: "carton", ar: "كرتونة", en: "carton" },
  { id: "kg", fr: "kg", ar: "كغ", en: "kg" },
  { id: "litre", fr: "litre", ar: "لتر", en: "litre" },
  { id: "palette", fr: "palette", ar: "منصة", en: "pallet" },
  { id: "metre", fr: "mètre", ar: "متر", en: "metre" },
];

export const SPACE_TYPES: readonly Labeled[] = [
  { id: "AMBIENT", fr: "Ambiant", ar: "عادي", en: "Ambient" },
  { id: "CHILLED", fr: "Frais", ar: "مبرد", en: "Chilled" },
  { id: "FROZEN", fr: "Congelé", ar: "مجمد", en: "Frozen" },
  { id: "SECURE", fr: "Sécurisé", ar: "مؤمن", en: "Secure" },
  { id: "OUTDOOR", fr: "Extérieur", ar: "خارجي", en: "Outdoor" },
];

export const SPACE_SERVICES: readonly Labeled[] = [
  { id: "RECEPTION", fr: "Réception", ar: "استلام", en: "Goods receipt" },
  { id: "PICKING", fr: "Préparation de commandes", ar: "تحضير الطلبيات", en: "Order picking" },
  { id: "DELIVERY", fr: "Livraison", ar: "توصيل", en: "Delivery" },
  { id: "CCTV", fr: "Vidéosurveillance", ar: "مراقبة بالكاميرات", en: "CCTV" },
  { id: "ACCESS_24_7", fr: "Accès 24/7", ar: "دخول 24/7", en: "24/7 access" },
];

export const AVAILABILITY_BANDS: readonly Labeled[] = [
  { id: "AVAILABLE", fr: "Disponible", ar: "متوفر", en: "Available" },
  { id: "LIMITED", fr: "Limité", ar: "محدود", en: "Limited" },
  { id: "OUT", fr: "Rupture", ar: "نفاد", en: "Out of stock" },
];

export const FAILURE_REASONS: readonly Labeled[] = [
  { id: "ABSENT", fr: "Client absent", ar: "الزبون غائب", en: "Customer absent" },
  { id: "REFUSED", fr: "Colis refusé", ar: "رفض الطرد", en: "Parcel refused" },
  { id: "UNREACHABLE", fr: "Téléphone injoignable", ar: "الهاتف لا يرد", en: "Phone unreachable" },
  { id: "WRONG_ADDRESS", fr: "Adresse introuvable", ar: "عنوان غير صحيح", en: "Address not found" },
  { id: "POSTPONED", fr: "Report demandé", ar: "طلب التأجيل", en: "Asked to postpone" },
  { id: "NO_CASH", fr: "Pas d'argent sur place", ar: "لا يملك المبلغ", en: "No cash on hand" },
];

export const COLLECTION_GAP_REASONS: readonly Labeled[] = [
  { id: "PARTIAL", fr: "Paiement partiel", ar: "دفع جزئي", en: "Partial payment" },
  { id: "DISCOUNT", fr: "Remise accordée", ar: "تخفيض ممنوح", en: "Discount given" },
  { id: "ITEM_MISSING", fr: "Article manquant", ar: "منتج ناقص", en: "Item missing" },
  { id: "OTHER", fr: "Autre", ar: "أخرى", en: "Other" },
];

export function label(list: readonly Labeled[], id: string | null | undefined, locale: string) {
  const it = list.find((x) => x.id === id);
  return it ? (locale === "ar" ? it.ar : locale === "en" ? (it.en ?? it.fr) : it.fr) : "";
}
