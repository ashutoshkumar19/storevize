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
  'bn-IN': {
    shop: 'ক্যাটালগ',
    about: 'আমাদের সম্পর্কে',
    journal: 'জার্নাল',
    account: 'অর্ডার ও অ্যাকাউন্ট',
    searchPlaceholder: 'পণ্য বা SKU খুঁজুন…',
    addToBag: 'ব্যাগে যোগ করুন',
    outOfStock: 'স্টক শেষ',
    checkout: 'চেকআউট করুন',
    yourBag: 'শপিং ব্যাগ',
    emptyBag: 'আপনার ব্যাগ খালি।',
    continueShopping: 'ক্যাটালগ দেখুন',
    allCategories: 'সব বিভাগ',
  },
  'ta-IN': {
    shop: 'பட்டியல்',
    about: 'எங்களைப் பற்றி',
    journal: 'பதிவுகள்',
    account: 'ஆர்டர்கள் & கணக்கு',
    searchPlaceholder: 'பொருட்கள் அல்லது SKU தேடுங்கள்…',
    addToBag: 'பையில் சேர்',
    outOfStock: 'கையிருப்பு இல்லை',
    checkout: 'செக்அவுட்',
    yourBag: 'ஷாப்பிங் பை',
    emptyBag: 'உங்கள் பை காலியாக உள்ளது.',
    continueShopping: 'பட்டியலைப் பார்',
    allCategories: 'அனைத்து வகைகள்',
  },
  'te-IN': {
    shop: 'కేటలాగ్',
    about: 'మా గురించి',
    journal: 'జర్నల్',
    account: 'ఆర్డర్లు & ఖాతా',
    searchPlaceholder: 'ఉత్పత్తులు లేదా SKU వెతకండి…',
    addToBag: 'బ్యాగ్‌లో వేయండి',
    outOfStock: 'స్టాక్ లేదు',
    checkout: 'చెక్అవుట్',
    yourBag: 'షాపింగ్ బ్యాగ్',
    emptyBag: 'మీ బ్యాగ్ ఖాళీగా ఉంది.',
    continueShopping: 'కేటలాగ్ చూడండి',
    allCategories: 'అన్ని వర్గాలు',
  },
  'mr-IN': {
    shop: 'कॅटलॉग',
    about: 'आमच्याबद्दल',
    journal: 'ब्लॉग',
    account: 'ऑर्डर आणि खाते',
    searchPlaceholder: 'उत्पादने किंवा SKU शोधा…',
    addToBag: 'बॅगेत टाका',
    outOfStock: 'स्टॉक संपला',
    checkout: 'चेकआउट करा',
    yourBag: 'शॉपिंग बॅग',
    emptyBag: 'तुमची बॅग रिकामी आहे.',
    continueShopping: 'कॅटलॉग पहा',
    allCategories: 'सर्व श्रेणी',
  },
  'gu-IN': {
    shop: 'કેટલોગ',
    about: 'અમારા વિશે',
    journal: 'જર્નલ',
    account: 'ઓર્ડર અને ખાતું',
    searchPlaceholder: 'ઉત્પાદનો અથવા SKU શોધો…',
    addToBag: 'બેગમાં ઉમેરો',
    outOfStock: 'સ્ટોક નથી',
    checkout: 'ચેકઆઉટ કરો',
    yourBag: 'શોપિંગ બેગ',
    emptyBag: 'તમારી બેગ ખાલી છે.',
    continueShopping: 'કેટલોગ જુઓ',
    allCategories: 'બધી શ્રેણીઓ',
  },
  'kn-IN': {
    shop: 'ಕ್ಯಾಟಲಾಗ್',
    about: 'ನಮ್ಮ ಬಗ್ಗೆ',
    journal: 'ಜರ್ನಲ್',
    account: 'ಆರ್ಡರ್‌ಗಳು ಮತ್ತು ಖಾತೆ',
    searchPlaceholder: 'ಉತ್ಪನ್ನಗಳು ಅಥವಾ SKU ಹುಡುಕಿ…',
    addToBag: 'ಬ್ಯಾಗ್‌ಗೆ ಸೇರಿಸಿ',
    outOfStock: 'ಸ್ಟಾಕ್ ಇಲ್ಲ',
    checkout: 'ಚೆಕ್‌ಔಟ್',
    yourBag: 'ಶಾಪಿಂಗ್ ಬ್ಯಾಗ್',
    emptyBag: 'ನಿಮ್ಮ ಬ್ಯಾಗ್ ಖಾಲಿಯಾಗಿದೆ.',
    continueShopping: 'ಕ್ಯಾಟಲಾಗ್ ನೋಡಿ',
    allCategories: 'ಎಲ್ಲಾ ವರ್ಗಗಳು',
  },
  'ml-IN': {
    shop: 'കാറ്റലോഗ്',
    about: 'ഞങ്ങളെക്കുറിച്ച്',
    journal: 'ജേണൽ',
    account: 'ഓർഡറുകളും അക്കൗണ്ടും',
    searchPlaceholder: 'ഉൽപ്പന്നങ്ങളോ SKU-വോ തിരയുക…',
    addToBag: 'ബാഗിൽ ചേർക്കുക',
    outOfStock: 'സ്റ്റോക്കില്ല',
    checkout: 'ചെക്കൗട്ട്',
    yourBag: 'ഷോപ്പിംഗ് ബാഗ്',
    emptyBag: 'നിങ്ങളുടെ ബാഗ് ശൂന്യമാണ്.',
    continueShopping: 'കാറ്റലോഗ് കാണുക',
    allCategories: 'എല്ലാ വിഭാഗങ്ങളും',
  },
  'pa-IN': {
    shop: 'ਕੈਟਾਲਾਗ',
    about: 'ਸਾਡੇ ਬਾਰੇ',
    journal: 'ਜਰਨਲ',
    account: 'ਆਰਡਰ ਅਤੇ ਖਾਤਾ',
    searchPlaceholder: 'ਉਤਪਾਦ ਜਾਂ SKU ਖੋਜੋ…',
    addToBag: 'ਬੈਗ ਵਿੱਚ ਪਾਓ',
    outOfStock: 'ਸਟਾਕ ਖਤਮ',
    checkout: 'ਚੈੱਕਆਉਟ',
    yourBag: 'ਸ਼ਾਪਿੰਗ ਬੈਗ',
    emptyBag: 'ਤੁਹਾਡਾ ਬੈਗ ਖਾਲੀ ਹੈ।',
    continueShopping: 'ਕੈਟਾਲਾਗ ਵੇਖੋ',
    allCategories: 'ਸਾਰੀਆਂ ਸ਼੍ਰੇਣੀਆਂ',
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
