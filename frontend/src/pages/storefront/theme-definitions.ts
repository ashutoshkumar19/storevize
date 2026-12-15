export {
  ALL_THEMES,
  ALL_THEMES_ALPHABETICAL,
  THEME_CARD_VARIANTS,
  THEME_DEFINITIONS,
  THEME_HERO_LAYOUTS,
  THEME_INDUSTRY_GROUPS,
  VALID_THEME_IDS,
  type ThemeCardVariant,
  type ThemeHeroLayout,
  type ThemeIndustryGroup,
  type ThemeVisualDefinition,
} from '../../../../shared/theme-catalog';
export { getContrastRatio, getContrastTextColor } from '../../../../shared/theme-utils';
export {
  UI_LIBRARIES,
  UI_LIBRARY_MAP,
  VALID_UI_LIBRARY_IDS,
  type UiLibraryDefinition,
  type UiLibraryId,
} from '../../../../shared/ui-libraries';

export const LOCALE_STRINGS: Record<
  string,
  {
    shop: string;
    about: string;
    journal: string;
    account: string;
    searchPlaceholder: string;
    addToBag: string;
    outOfStock: string;
    checkout: string;
    yourBag: string;
    emptyBag: string;
    continueShopping: string;
    allCategories: string;
  }
> = {
  'en-US': {
    shop: 'Catalog',
    about: 'About',
    journal: 'Journal',
    account: 'Orders & B2B',
    searchPlaceholder: 'Search products or SKUs…',
    addToBag: 'Add to Bag',
    outOfStock: 'Out of Stock',
    checkout: 'Proceed to Checkout',
    yourBag: 'Shopping Bag',
    emptyBag: 'Your bag is currently empty.',
    continueShopping: 'Browse Catalog',
    allCategories: 'All Categories',
  },
  'en-IN': {
    shop: 'Catalog',
    about: 'About',
    journal: 'Journal',
    account: 'Orders & B2B',
    searchPlaceholder: 'Search products, SKUs or HSN…',
    addToBag: 'Add to Bag',
    outOfStock: 'Out of Stock',
    checkout: 'Proceed to Checkout',
    yourBag: 'Shopping Bag',
    emptyBag: 'Your shopping bag is empty.',
    continueShopping: 'Browse Catalog',
    allCategories: 'All Categories',
  },
  'hi-IN': {
    shop: 'कैटलॉग',
    about: 'हमारे बारे में',
    journal: 'ब्लॉग',
    account: 'ऑर्डर और B2B',
    searchPlaceholder: 'उत्पाद या SKU खोजें…',
    addToBag: 'बैग में जोड़ें',
    outOfStock: 'स्टॉक समाप्त',
    checkout: 'चेकआउट करें',
    yourBag: 'शॉपिंग बैग',
    emptyBag: 'आपका बैग अभी खाली है।',
    continueShopping: 'कैटलॉग देखें',
    allCategories: 'सभी श्रेणियां',
  },
  'fr-FR': {
    shop: 'Catalogue',
    about: 'Maison',
    journal: 'Journal',
    account: 'Commandes & B2B',
    searchPlaceholder: 'Rechercher un produit…',
    addToBag: 'Ajouter au panier',
    outOfStock: 'Épuisé',
    checkout: 'Passer commande',
    yourBag: 'Votre panier',
    emptyBag: 'Votre panier est vide.',
    continueShopping: 'Voir le catalogue',
    allCategories: 'Toutes les catégories',
  },
  'de-DE': {
    shop: 'Katalog',
    about: 'Über uns',
    journal: 'Magazin',
    account: 'Bestellungen & B2B',
    searchPlaceholder: 'Produkte oder SKU suchen…',
    addToBag: 'In den Warenkorb',
    outOfStock: 'Ausverkauft',
    checkout: 'Zur Kasse',
    yourBag: 'Warenkorb',
    emptyBag: 'Ihr Warenkorb ist leer.',
    continueShopping: 'Katalog ansehen',
    allCategories: 'Alle Kategorien',
  },
  'es-ES': {
    shop: 'Catálogo',
    about: 'Historia',
    journal: 'Diario',
    account: 'Pedidos y B2B',
    searchPlaceholder: 'Buscar productos o SKU…',
    addToBag: 'Añadir a la bolsa',
    outOfStock: 'Agotado',
    checkout: 'Finalizar compra',
    yourBag: 'Tu bolsa',
    emptyBag: 'Tu bolsa está vacía.',
    continueShopping: 'Ver catálogo',
    allCategories: 'Todas las categorías',
  },
};

export function radiusClass(r: 'none' | 'sm' | 'md' | 'full'): string {
  switch (r) {
    case 'none':
      return 'rounded-none';
    case 'sm':
      return 'rounded';
    case 'full':
      return 'rounded-full';
    default:
      return 'rounded-lg';
  }
}
