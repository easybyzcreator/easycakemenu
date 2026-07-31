export interface Category {
  id: string;
  title: string;
  order: number;
}

export type PriceType = 'fixed' | 'starting' | 'consult';

export interface Product {
  id: string;
  title: string;
  description: string;
  price: number;
  priceType?: PriceType;
  image: string; // Base64
  categoryId?: string;
  isCustomCake?: boolean;
  galleryCategoryId?: string;
  isActive?: boolean;
}

export interface CartItem {
  id: string;
  productId: string;
  quantity: number;
  customOptions?: {
    size: string;
    dough: string;
    fillings: string[];
    frosting: string;
    topo?: string;
    galleryImage?: string;
  };
}

export interface Order {
  id: string;
  customerName: string;
  phone: string;
  address: string;
  street?: string;
  number?: string;
  zipCode?: string;
  city?: string;
  pickupDate?: string;
  birthday: string;
  observation: string;
  email: string;
  items: {
    title: string;
    quantity: number;
    price: number;
    customOptions?: {
      size?: string;
      dough?: string;
      fillings?: string[];
      frosting?: string;
      topo?: string;
      selectedImage?: string;
    };
  }[];
  total: number;
  createdAt: any;
}

export interface CustomCakeOptions {
  sizes: string[];
  doughs: string[];
  fillings: string[];
  frostings: string[];
  topos: string[];
  fillingLimit: number;
}

export interface GalleryCategory {
  id: string;
  name: string;
  images: string[];
}

export interface Settings {
  logo: string;
  primaryColor: string;
  whatsappNumber: string;
  whatsappCountryCode?: string;
  slug: string;
  brandName: string;
  adminPassword?: string;
  slogan?: string;
  whatsappClosingMessage?: string;
  backgroundImage?: string;
  glassColor?: string;
  textColor?: string;
  customCakeOptions?: CustomCakeOptions;
  galleryCategories?: GalleryCategory[];
  language?: 'pt' | 'en';
  checkoutTitle?: string;
  infoBlock1Title?: string;
  infoBlock1Text?: string;
  infoBlock2Title?: string;
  infoBlock2Text?: string;
  welcomeActive?: boolean;
  welcomeTitle?: string;
  welcomeButtonText?: string;
  welcomeSubtitle?: string;
  welcomeDescription?: string;
  welcomeFooterText?: string;
}
