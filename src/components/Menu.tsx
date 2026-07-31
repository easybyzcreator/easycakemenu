import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, onSnapshot, addDoc, serverTimestamp, doc, query, orderBy } from 'firebase/firestore';
import { Product, Order, Settings, Category, CartItem, GalleryCategory } from '../types';
import { Plus, Minus, ShoppingBag, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

const translations = {
  pt: {
    cartTitle: 'Seu Carrinho',
    emptyCart: 'Seu carrinho está vazio',
    total: 'Total',
    next: 'Próximo: Seus Dados',
    back: 'Voltar',
    finish: 'Finalizar Pedido',
    fullName: 'Nome Completo',
    phone: 'Telefone',
    email: 'E-mail',
    birthday: 'Aniversário (Dia/Mês)',
    birthdayPlaceholder: 'DD/MM',
    street: 'Rua/Avenida',
    number: 'Nº/Apto',
    zipCode: 'CEP',
    city: 'Cidade',
    observation: 'Observação',
    orderDetails: 'Detalhes do seu Pedido',
    customCakeTitle: 'Personalize seu Bolo',
    chooseModel: 'Escolha o Modelo',
    chooseSize: 'Escolha o Tamanho',
    chooseDough: 'Escolha a Massa',
    chooseFillings: 'Escolha os Recheios',
    chooseFrosting: 'Escolha a Cobertura',
    limitReached: 'Limite atingido',
    addToCart: 'Adicionar ao Carrinho',
    whatsappOrder: 'Pedido',
    whatsappData: 'Dados do Cliente',
    whatsappItems: 'Itens do Pedido',
    whatsappTotal: 'Total do Pedido',
    whatsappDate: 'Data',
    whatsappAt: 'às',
    pickupDate: 'Data de Entrega/Retirada',
    pickupDatePlaceholder: 'DD/MM/AAAA',
    consultMessage: 'Existem itens no pedido com valores a consultar. Aguarde a confirmação pelo WhatsApp.'
  },
  en: {
    cartTitle: 'Your Cart',
    emptyCart: 'Your cart is empty',
    total: 'Total',
    next: 'Next: Your Details',
    back: 'Back',
    finish: 'Finish Order',
    fullName: 'Full Name',
    phone: 'Phone',
    email: 'E-mail',
    birthday: 'Birthday (Month/Day)',
    birthdayPlaceholder: 'MM/DD',
    street: 'Street/Avenue',
    number: 'No./Apt',
    zipCode: 'Zip Code',
    city: 'City',
    observation: 'Observation',
    orderDetails: 'Order Details',
    customCakeTitle: 'Customize your Cake',
    chooseModel: 'Choose Model',
    chooseSize: 'Choose Size',
    chooseDough: 'Choose Dough',
    chooseFillings: 'Choose Fillings',
    chooseFrosting: 'Choose Frosting',
    limitReached: 'Limit reached',
    addToCart: 'Add to Cart',
    whatsappOrder: 'Order',
    whatsappData: 'Customer Data',
    whatsappItems: 'Order Items',
    whatsappTotal: 'Order Total',
    whatsappDate: 'Date',
    whatsappAt: 'at',
    pickupDate: 'Pickup/Delivery Date',
    pickupDatePlaceholder: 'MM/DD/YYYY',
    consultMessage: 'There are items with values to be consulted. Please wait for confirmation via WhatsApp.'
  }
};

export default function Menu({ settings }: { settings: Settings }) {
  const t = translations[settings.language || 'pt'];
  const currencySymbol = settings.language === 'en' ? '$' : 'R$';
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [galleryCategories, setGalleryCategories] = useState<GalleryCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProductForDetails, setSelectedProductForDetails] = useState<Product | null>(null);
  const [detailsQuantity, setDetailsQuantity] = useState(1);
  const [hasDismissedWelcome, setHasDismissedWelcome] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [selectedProductForCustom, setSelectedProductForCustom] = useState<Product | null>(null);
  const [customCakeSelections, setCustomCakeSelections] = useState({
    size: '',
    dough: '',
    fillings: [] as string[],
    frosting: '',
    topo: '',
    galleryImage: ''
  });
  const [checkoutStep, setCheckoutStep] = useState<'summary' | 'form'>('summary');
  const [formData, setFormData] = useState({
    nome: '',
    telefone: '',
    endereco: '',
    street: '',
    number: '',
    zipCode: '',
    city: '',
    pickupDate: '',
    aniversario: '',
    observacao: '',
    email: ''
  });

  useEffect(() => {
    console.log('Menu: Inicilizando listeners...');
    setLoading(true);
    
    const unsubProducts = onSnapshot(query(collection(db, 'produtos'), orderBy('title')), (snapshot) => {
      const fetchedProducts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
      console.log('Menu: Produtos carregados:', fetchedProducts.length);
      setProducts(fetchedProducts);
      setLoading(false);
    }, (error) => {
      console.error('Menu: Erro ao carregar produtos:', error);
      setLoading(false);
    });

    const unsubCategories = onSnapshot(query(collection(db, 'categorias'), orderBy('order', 'asc')), (snapshot) => {
      const fetchedCategories = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category));
      console.log('Menu: Categorias carregadas:', fetchedCategories.length);
      setCategories(fetchedCategories);
    }, (error) => {
      console.error('Menu: Erro ao carregar categorias:', error);
    });

    const unsubGallery = onSnapshot(collection(db, 'galerias'), (snapshot) => {
      if (snapshot.empty && settings?.galleryCategories && settings.galleryCategories.length > 0) {
        setGalleryCategories(settings.galleryCategories);
      } else {
        const fetchedGallery = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GalleryCategory));
        setGalleryCategories(fetchedGallery);
      }
    }, (error) => {
      console.error('Menu: Erro ao carregar galeria:', error);
    });

    return () => {
      unsubProducts();
      unsubCategories();
      unsubGallery();
    };
  }, []);

  const addToCart = (product: Product) => {
    if (product.isCustomCake) {
      setSelectedProductForCustom(product);
      setCustomCakeSelections({
        size: '',
        dough: '',
        fillings: [],
        frosting: '',
        galleryImage: ''
      });
      setIsCustomModalOpen(true);
      return;
    }

    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id && !item.customOptions);
      if (existing) {
        return prev.map(item => item === existing ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { id: Math.random().toString(36).substr(2, 9), productId: product.id, quantity: 1 }];
    });
  };

  const addDetailsToCart = (product: Product, quantity: number) => {
    if (product.isCustomCake) {
      setSelectedProductForCustom(product);
      setCustomCakeSelections({
        size: '',
        dough: '',
        fillings: [],
        frosting: '',
        galleryImage: ''
      });
      setIsCustomModalOpen(true);
      setSelectedProductForDetails(null);
      return;
    }

    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id && !item.customOptions);
      if (existing) {
        return prev.map(item => item === existing ? { ...item, quantity: item.quantity + quantity } : item);
      }
      return [...prev, { id: Math.random().toString(36).substr(2, 9), productId: product.id, quantity }];
    });
    setSelectedProductForDetails(null);
  };

  const addCustomCakeToCart = () => {
    if (!selectedProductForCustom) return;
    
    setCart(prev => [
      ...prev, 
      { 
        id: Math.random().toString(36).substr(2, 9), 
        productId: selectedProductForCustom.id, 
        quantity: 1,
        customOptions: { ...customCakeSelections }
      }
    ]);
    setIsCustomModalOpen(false);
    setSelectedProductForCustom(null);
  };

  const removeFromCart = (cartItemId: string) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === cartItemId);
      if (existing && existing.quantity > 1) {
        return prev.map(item => item.id === cartItemId ? { ...item, quantity: item.quantity - 1 } : item);
      }
      return prev.filter(item => item.id !== cartItemId);
    });
  };

  const cartItemsCount = cart.reduce((total, item) => total + item.quantity, 0);
  const cartTotal = cart.reduce((total, item) => {
    const product = products.find(p => p.id === item.productId);
    return total + (product?.price || 0) * item.quantity;
  }, 0);

  const handleFinalizar = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const hasConsultItems = cart.some(item => products.find(p => p.id === item.productId)?.priceType === 'consult');
    
    const orderItems = cart.map(item => {
      const product = products.find(p => p.id === item.productId)!;
      return {
        title: product.title,
        quantity: item.quantity,
        price: product.price || 0,
        priceType: product.priceType || 'fixed',
        customOptions: item.customOptions || null
      };
    });

    const orderData: Omit<Order, 'id'> = {
      customerName: formData.nome,
      phone: formData.telefone,
      address: `${formData.street}, ${formData.number || 'S/N'} - ${formData.city} (${formData.zipCode})`,
      street: formData.street,
      number: formData.number || '',
      zipCode: formData.zipCode,
      city: formData.city,
      pickupDate: formData.pickupDate || '',
      birthday: formData.aniversario || '',
      observation: formData.observacao || '',
      email: formData.email || '',
      items: orderItems,
      total: cartTotal,
      createdAt: serverTimestamp()
    };

    try {
      console.log('Finalizando pedido...', orderData);
      await addDoc(collection(db, 'pedidos'), orderData);
      
      const now = new Date();
      const timeStr = now.toLocaleTimeString(settings.language === 'en' ? 'en-US' : 'pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
      const dateStr = now.toLocaleDateString(settings.language === 'en' ? 'en-US' : 'pt-BR', { timeZone: 'America/Sao_Paulo' });

      let message = `*${t.whatsappOrder} - ${settings.brandName || settings.slug}*\n`;
      message += `*${t.whatsappDate}:* ${dateStr} ${t.whatsappAt} ${timeStr}\n\n`;
      
      message += `*--- ${t.whatsappData} ---*\n`;
      message += `*${t.fullName}:* ${formData.nome}\n`;
      message += `*${t.phone}:* ${formData.telefone}\n`;
      message += `*${t.email}:* ${formData.email}\n`;
      message += `*${t.birthday}:* ${formData.aniversario}\n`;
      message += `*${t.street}:* ${formData.street}\n`;
      message += `*${t.number}:* ${formData.number || '-'}\n`;
      message += `*${t.zipCode}:* ${formData.zipCode}\n`;
      message += `*${t.city}:* ${formData.city}\n`;
      message += `*${t.pickupDate}:* ${formData.pickupDate || '-'}\n`;
      message += `*${t.observation}:* ${formData.observacao || '-'}\n\n`;

      message += `*--- ${t.whatsappItems} ---*\n`;
      orderItems.forEach(item => {
        if (item.priceType === 'consult') {
          message += `• ${item.quantity}x ${item.title} - (Valor a Consultar)\n`;
        } else {
          const prefix = item.priceType === 'starting' ? 'A partir de ' : '';
          message += `• ${item.quantity}x ${item.title} - ${prefix}${currencySymbol} ${(item.price * item.quantity).toFixed(2).replace('.', ',')}\n`;
        }
        if (item.customOptions) {
          const options = [];
          if (item.customOptions.size) options.push(item.customOptions.size);
          if (item.customOptions.dough) options.push(item.customOptions.dough);
          if (item.customOptions.fillings?.length) options.push(item.customOptions.fillings.join(', '));
          if (item.customOptions.frosting) options.push(item.customOptions.frosting);
          if (item.customOptions.topo) options.push(`Topo: ${item.customOptions.topo}`);
          
          if (options.length > 0) {
            message += `  (${options.join(', ')})\n`;
          }
        }
      });

      message += `\n*${t.whatsappTotal}:* ${currencySymbol} ${cartTotal.toFixed(2).replace('.', ',')}\n`;
      
      if (hasConsultItems) {
        message += `\n⚠️ *${t.consultMessage}*\n`;
      }
      
      message += `\n${settings.whatsappClosingMessage || (settings.language === 'en' ? 'Thank you for your order, we will contact you shortly for confirmation!' : 'Obrigada pelo pedido, aguarde que entraremos em contato para confirmação!')}`;

      const encodedMessage = encodeURIComponent(message);
      const countryCode = settings.whatsappCountryCode?.replace(/\D/g, '') || '55';
      let whatsappNumber = settings.whatsappNumber?.replace(/\D/g, '') || '';
      
      // Remove country code from number if it's already there to avoid doubling (e.g. 5555...)
      if (whatsappNumber.startsWith(countryCode)) {
        whatsappNumber = whatsappNumber.slice(countryCode.length);
      }
      
      if (!whatsappNumber) {
        alert('Erro: Número de WhatsApp não configurado corretamente no painel administrativo.');
        return;
      }

      const whatsappUrl = `https://wa.me/${countryCode}${whatsappNumber}?text=${encodedMessage}`;
      console.log('Redirecionando para WhatsApp:', whatsappUrl);
      
      // Clear cart and form before redirecting
      setCart([]);
      setIsModalOpen(false);
      setFormData({ 
        nome: '', 
        telefone: '', 
        endereco: '', 
        street: '',
        number: '',
        zipCode: '',
        city: '',
        pickupDate: '',
        aniversario: '', 
        observacao: '', 
        email: '' 
      });

      // Try window.open first, then fallback to location.href
      try {
        const win = window.open(whatsappUrl, '_blank');
        if (!win || win.closed || typeof win.closed === 'undefined') {
          window.location.href = whatsappUrl;
        }
      } catch (e) {
        window.location.href = whatsappUrl;
      }
    } catch (error) {
      console.error("Erro ao salvar pedido:", error);
      alert('Erro ao finalizar pedido. Por favor, tente novamente.');
    }
  };

  if (loading) return null;

  if (settings?.welcomeActive && !hasDismissedWelcome) {
    return (
      <div className="flex-grow flex items-center justify-center p-4 min-h-[92vh]">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white/40 backdrop-blur-xl border border-white/25 max-w-[420px] w-full p-8 md:p-10 text-center rounded-[3rem] flex flex-col items-center shadow-2xl my-auto"
        >
          {/* Top Logo */}
          <div 
            className="w-40 h-40 rounded-full border-[6px] shadow-xl overflow-hidden mb-8 flex items-center justify-center bg-white/20"
            style={{ borderColor: settings.primaryColor }}
          >
            <img 
              src={settings.logo || 'https://i.ibb.co/4ZxzxM8p/easycakemenu.png'} 
              alt="Logo" 
              className="w-full h-full object-cover rounded-full"
              referrerPolicy="no-referrer"
            />
          </div>

          {/* Title */}
          <h1 
            className="text-3xl font-serif font-bold italic mb-4 tracking-tight text-center" 
            style={{ color: settings.textColor || '#000000' }}
          >
            {settings.welcomeTitle || settings.brandName || 'Easy Cake Menu'}
          </h1>

          {/* Elegant Divider */}
          <div className="flex items-center gap-4 w-full max-w-[140px] mb-6">
            <div className="h-[1px] bg-black/10 flex-grow" />
            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: settings.primaryColor }} />
            <div className="h-[1px] bg-black/10 flex-grow" />
          </div>

          {/* Subtitle */}
          <h2 
            className="text-[1.3rem] font-serif italic mb-4 text-center leading-tight opacity-95" 
            style={{ color: settings.textColor || '#000000' }}
          >
            {settings.welcomeSubtitle || 'Cardápio Digital Interativo'}
          </h2>

          {/* Presentation Text */}
          <p 
            className="text-[0.95rem] leading-relaxed opacity-80 mb-8 max-w-[300px] text-center font-sans font-medium" 
            style={{ color: settings.textColor || '#000000' }}
          >
            {settings.welcomeDescription || 'Explore nossas demonstrações e veja como o seu cardápio pode ser moderno, prático e eficiente.'}
          </p>

          {/* Action Button */}
          <button 
            onClick={() => setHasDismissedWelcome(true)} 
            className="w-full py-4 rounded-full text-white font-sans font-bold text-sm md:text-base tracking-wider uppercase shadow-xl transition-all active:scale-95 hover:brightness-110" 
            style={{ backgroundColor: settings.primaryColor }}
          >
            {settings.welcomeButtonText || 'START MY EXPERIENCE'}
          </button>

          {/* Footer Text */}
          {settings.welcomeFooterText && (
            <p 
              className="text-[10px] tracking-[0.2em] uppercase font-sans font-bold opacity-60 mt-6 text-center" 
              style={{ color: settings.textColor || '#000000' }}
            >
              {settings.welcomeFooterText}
            </p>
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex-grow flex flex-col items-center p-4 pb-32">
      <div className="mt-8 mb-4 relative">
        <div className="w-40 h-40 rounded-full bg-white p-1 shadow-2xl overflow-hidden flex items-center justify-center border-4 border-white">
          <img 
            src={settings.logo} 
            alt="Logo" 
            className="w-full h-full object-cover rounded-full"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>

      <h1 className="text-4xl font-serif font-bold mb-2 text-center tracking-tight" style={{ color: settings.primaryColor }}>
        {settings.brandName || 'Easy Cake Menu'}
      </h1>
      <p className="font-medium mb-12 text-center" style={{ color: settings.textColor || '#3f2b1b' }}>
        {settings.slogan || 'O sabor que você merece, a um clique de distância.'}
      </p>

      <div className="w-full max-w-2xl space-y-12">
        {categories.length > 0 ? (
          categories.map((category) => {
            const categoryProducts = products.filter(p => p.categoryId === category.id && p.isActive !== false);
            if (categoryProducts.length === 0) return null;

            return (
              <div key={category.id} className="space-y-6">
                <div className="border-b border-white/20 pb-2">
                  <h2 className="text-2xl font-serif font-italic italic" style={{ color: settings.primaryColor }}>
                    {category.title}
                  </h2>
                </div>
                <div className="space-y-4">
                  {categoryProducts.map((product) => (
                    <motion.div 
                      key={product.id}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      className="glass rounded-2xl p-4 flex gap-4 items-center"
                    >
                      <div className="w-24 h-24 rounded-xl overflow-hidden flex-shrink-0 bg-white/50">
                        <img src={product.image} alt={product.title} className="w-full h-full object-cover" />
                      </div>
                      <div className="flex-grow text-black">
                        <h3 className="text-xl font-serif font-bold mb-1 text-black">{product.title}</h3>
                        <p className="text-sm line-clamp-2 mb-1 text-black">{product.description}</p>
                        {!product.isCustomCake && (
                          <button 
                            onClick={() => {
                              setSelectedProductForDetails(product);
                              setDetailsQuantity(1);
                            }}
                            className="text-xs font-bold underline mb-2 block hover:opacity-80 uppercase tracking-wider text-left"
                            style={{ color: settings.primaryColor }}
                          >
                            {settings.language === 'en' ? 'VIEW DETAILS' : 'VER DETALHES'}
                          </button>
                        )}
                        <p className="text-lg font-bold" style={{ color: settings.primaryColor }}>
                          {product.priceType === 'consult' ? (
                            'Consultar Valor'
                          ) : (
                            `${product.priceType === 'starting' ? 'A partir de ' : ''}${currencySymbol} ${product.price.toFixed(2).replace('.', ',')}`
                          )}
                        </p>
                      </div>
                      <div className="flex flex-col items-center gap-2">
                        {cart.filter(item => item.productId === product.id).length > 0 && (
                          <div className="flex flex-col items-center gap-2">
                            <button 
                              onClick={() => addToCart(product)}
                              className="p-2 rounded-full text-white shadow-lg"
                              style={{ backgroundColor: settings.primaryColor }}
                            >
                              <Plus size={20} />
                            </button>
                            <span className="font-bold">
                              {cart.filter(item => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0)}
                            </span>
                            {!product.isCustomCake && (
                              <button 
                                onClick={() => {
                                  const item = cart.find(i => i.productId === product.id);
                                  if (item) removeFromCart(item.id);
                                }}
                                className="p-2 rounded-full bg-white shadow-md border border-gray-200"
                                style={{ color: '#000000' }}
                              >
                                <Minus size={20} style={{ color: '#000000' }} />
                              </button>
                            )}
                          </div>
                        )}
                        {cart.filter(item => item.productId === product.id).length === 0 && (
                          <button 
                            onClick={() => addToCart(product)}
                            className="p-3 rounded-full text-white shadow-lg"
                            style={{ backgroundColor: settings.primaryColor }}
                          >
                            <Plus size={24} />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center p-12 opacity-60 glass rounded-2xl">
            Nenhum produto encontrado.
          </div>
        )}
      </div>

      <AnimatePresence>
        {cartItemsCount > 0 && (
          <motion.div 
            initial={{ y: 100 }}
            animate={{ y: 0 }}
            exit={{ y: 100 }}
            className="fixed bottom-6 left-4 right-4 max-w-2xl mx-auto z-40"
          >
            <button 
              onClick={() => setIsModalOpen(true)}
              className="w-full h-16 rounded-2xl shadow-2xl flex items-center justify-between px-6 text-white font-bold text-lg transition-transform active:scale-95"
              style={{ backgroundColor: settings.primaryColor }}
            >
              <div className="flex items-center gap-3">
                <ShoppingBag size={24} />
                <span>Ver Pedido</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="bg-white/20 px-2 py-1 rounded-lg text-sm">{cartItemsCount} itens</span>
                <span>{currencySymbol} {cartTotal.toFixed(2).replace('.', ',')}</span>
              </div>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setIsModalOpen(false);
                setCheckoutStep('summary');
              }}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-lg bg-[#ece6db] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-2xl font-serif font-bold" style={{ color: '#000000' }}>
                  {checkoutStep === 'summary' ? t.cartTitle : t.finish}
                </h2>
                <button 
                  onClick={() => {
                    setIsModalOpen(false);
                    setCheckoutStep('summary');
                  }} 
                  className="p-2 hover:bg-gray-100 rounded-full"
                  style={{ color: '#000000' }}
                >
                  <X size={24} />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto">
                {checkoutStep === 'summary' ? (
                  <div className="space-y-6">
                    <div className="space-y-4">
                      {cart.map((item) => {
                        const product = products.find(p => p.id === item.productId);
                        if (!product) return null;
                        return (
                          <div key={item.id} className="flex items-center gap-4 bg-white/40 p-3 rounded-2xl border border-white/20">
                            <img src={product.image} alt={product.title} className="w-12 h-12 rounded-lg object-cover" />
                            <div className="flex-grow">
                              <h4 className="font-bold text-sm" style={{ color: '#000000' }}>{product.title}</h4>
                              {item.customOptions && (
                                <div className="text-[10px] leading-tight" style={{ color: 'rgba(0, 0, 0, 0.6)' }}>
                                  {item.customOptions.size} • {item.customOptions.dough} • {item.customOptions.fillings.join(', ')} • {item.customOptions.frosting}
                                </div>
                              )}
                              <p className="text-xs font-bold" style={{ color: settings.primaryColor }}>
                                {product.priceType === 'consult' ? (
                                  'Consultar Valor'
                                ) : (
                                  `${product.priceType === 'starting' ? 'A partir de ' : ''}${currencySymbol} ${(product.price * item.quantity).toFixed(2).replace('.', ',')}`
                                )}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <button 
                                onClick={() => removeFromCart(item.id)}
                                className="w-8 h-8 rounded-full bg-white flex items-center justify-center opacity-80 shadow-sm border border-gray-100"
                                style={{ color: '#000000' }}
                              >
                                <Minus size={16} style={{ color: '#000000' }} />
                              </button>
                              <span className="font-bold text-sm" style={{ color: '#000000' }}>{item.quantity}</span>
                              <button 
                                onClick={() => {
                                  if (!item.customOptions) {
                                    addToCart(product);
                                  } else {
                                    setCart(prev => prev.map(i => i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i));
                                  }
                                }}
                                className="w-8 h-8 rounded-full text-white flex items-center justify-center shadow-sm"
                                style={{ backgroundColor: settings.primaryColor }}
                              >
                                <Plus size={16} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    
                    <div className="pt-4 border-t border-gray-200 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-lg font-bold" style={{ color: '#000000' }}>{t.total}</span>
                        <span className="text-2xl font-bold" style={{ color: settings.primaryColor }}>
                          {currencySymbol} {cartTotal.toFixed(2).replace('.', ',')}
                        </span>
                      </div>
                      {cart.some(item => products.find(p => p.id === item.productId)?.priceType === 'consult') && (
                        <div className="p-3 rounded-xl bg-yellow-50 border border-yellow-100 text-[10px] text-yellow-800 font-medium">
                          {t.consultMessage}
                        </div>
                      )}
                    </div>

                    <button 
                      onClick={() => setCheckoutStep('form')}
                      className="w-full py-4 rounded-xl text-white font-bold text-lg shadow-xl transition-transform active:scale-95"
                      style={{ backgroundColor: settings.primaryColor }}
                    >
                      {t.next}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="text-center space-y-1">
                      <h3 className="text-xl font-serif font-bold" style={{ color: '#000000' }}>{t.orderDetails}</h3>
                      {settings.checkoutTitle && (
                        <p className="text-sm font-medium italic leading-relaxed px-4" style={{ color: '#000000' }}>
                          {settings.checkoutTitle}
                        </p>
                      )}
                    </div>

                    {(settings.infoBlock1Title || settings.infoBlock1Text || settings.infoBlock2Title || settings.infoBlock2Text) && (
                      <div className="grid grid-cols-1 gap-3">
                        {settings.infoBlock1Title && (
                          <div className="bg-white/50 p-4 rounded-2xl border border-white/20 shadow-sm">
                            <h4 className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: '#000000' }}>{settings.infoBlock1Title}</h4>
                            <p className="text-[10px] leading-relaxed" style={{ color: '#000000' }}>{settings.infoBlock1Text}</p>
                          </div>
                        )}
                        {settings.infoBlock2Title && (
                          <div className="bg-white/50 p-4 rounded-2xl border border-white/20 shadow-sm">
                            <h4 className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: '#000000' }}>{settings.infoBlock2Title}</h4>
                            <p className="text-[10px] leading-relaxed" style={{ color: '#000000' }}>{settings.infoBlock2Text}</p>
                          </div>
                        )}
                      </div>
                    )}

                    <form onSubmit={handleFinalizar} className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-black">{t.fullName}</label>
                        <input 
                          required
                          type="text" 
                          className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                          style={{ '--tw-ring-color': settings.primaryColor } as any}
                          value={formData.nome}
                          onChange={e => setFormData({...formData, nome: e.target.value})}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">{t.phone}</label>
                          <input 
                            required
                            type="tel" 
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={formData.telefone}
                            onChange={e => {
                              let val = e.target.value.replace(/\D/g, '');
                              const countryCode = settings.whatsappCountryCode || '+55';
                              if (countryCode === '+1') {
                                if (val.length > 10) val = val.slice(0, 10);
                                if (val.length > 6) val = `(${val.slice(0, 3)}) ${val.slice(3, 6)}-${val.slice(6)}`;
                                else if (val.length > 3) val = `(${val.slice(0, 3)}) ${val.slice(3)}`;
                              } else {
                                if (val.length > 11) val = val.slice(0, 11);
                                if (val.length > 7) val = `(${val.slice(0, 2)}) ${val.slice(2, 7)}-${val.slice(7)}`;
                                else if (val.length > 2) val = `(${val.slice(0, 2)}) ${val.slice(2)}`;
                              }
                              setFormData({...formData, telefone: val});
                            }}
                            placeholder={settings.whatsappCountryCode === '+1' ? '(999) 999-9999' : '(99) 99999-9999'}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">
                            {settings.whatsappCountryCode === '+55' ? 'Aniversário (Dia/Mês)' : t.birthday}
                          </label>
                          <input 
                            required
                            type="text" 
                            placeholder={settings.whatsappCountryCode === '+55' ? 'DD/MM' : t.birthdayPlaceholder}
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={formData.aniversario}
                            onChange={e => {
                              let val = e.target.value.replace(/\D/g, '');
                              if (val.length > 4) val = val.slice(0, 4);
                              if (val.length > 2) val = val.slice(0, 2) + '/' + val.slice(2);
                              setFormData({...formData, aniversario: val});
                            }}
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-black">{t.email}</label>
                        <input 
                          required
                          type="email" 
                          className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                          style={{ '--tw-ring-color': settings.primaryColor } as any}
                          value={formData.email}
                          onChange={e => setFormData({...formData, email: e.target.value})}
                        />
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">{t.street}</label>
                          <input 
                            required
                            type="text" 
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={formData.street}
                            onChange={e => setFormData({...formData, street: e.target.value})}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-xs font-bold uppercase text-black">{t.number}</label>
                            <input 
                              type="text" 
                              className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                              style={{ '--tw-ring-color': settings.primaryColor } as any}
                              value={formData.number}
                              onChange={e => setFormData({...formData, number: e.target.value})}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-bold uppercase text-black">{t.zipCode}</label>
                            <input 
                              required
                              type="text" 
                              className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                              style={{ '--tw-ring-color': settings.primaryColor } as any}
                              value={formData.zipCode}
                              onChange={e => setFormData({...formData, zipCode: e.target.value})}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">{t.city}</label>
                          <input 
                            required
                            type="text" 
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={formData.city}
                            onChange={e => setFormData({...formData, city: e.target.value})}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-bold uppercase text-black">
                            {settings.whatsappCountryCode === '+55' ? 'Data de Entrega/Retirada' : t.pickupDate}
                          </label>
                          <input 
                            required
                            type="text" 
                            placeholder={settings.whatsappCountryCode === '+55' ? 'DD/MM/AAAA' : t.pickupDatePlaceholder}
                            className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                            style={{ '--tw-ring-color': settings.primaryColor } as any}
                            value={formData.pickupDate}
                            onChange={e => {
                              let val = e.target.value.replace(/\D/g, '');
                              if (val.length > 8) val = val.slice(0, 8);
                              if (val.length > 4) val = val.slice(0, 2) + '/' + val.slice(2, 4) + '/' + val.slice(4);
                              else if (val.length > 2) val = val.slice(0, 2) + '/' + val.slice(2);
                              setFormData({...formData, pickupDate: val});
                            }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold uppercase text-black">{t.observation}</label>
                        <textarea 
                          rows={2}
                          className="w-full p-3 rounded-xl border border-gray-300 focus:ring-2 outline-none text-black"
                          style={{ '--tw-ring-color': settings.primaryColor } as any}
                          value={formData.observacao}
                          onChange={e => setFormData({...formData, observacao: e.target.value})}
                        />
                      </div>

                      <div className="flex gap-3 pt-4">
                        <button 
                          type="button"
                          onClick={() => setCheckoutStep('summary')}
                          className="px-6 py-4 rounded-xl bg-white border border-gray-200 font-bold"
                          style={{ color: '#000000' }}
                        >
                          {t.back}
                        </button>
                        <button 
                          type="submit"
                          className="flex-grow py-4 rounded-xl text-white font-bold text-lg shadow-xl transition-transform active:scale-95"
                          style={{ backgroundColor: settings.primaryColor }}
                        >
                          {t.finish}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isCustomModalOpen && selectedProductForCustom && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCustomModalOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-lg bg-[#ece6db] rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b border-gray-200 flex items-center justify-between bg-white/30">
                <h2 className="text-2xl font-serif font-bold" style={{ color: '#000000' }}>{t.customCakeTitle}</h2>
                <button 
                  onClick={() => setIsCustomModalOpen(false)} 
                  className="p-2 hover:bg-white/50 rounded-full transition-colors"
                  style={{ color: '#000000' }}
                >
                  <X size={24} />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto space-y-8 custom-scrollbar">
                {/* Gallery Selection */}
                {selectedProductForCustom.galleryCategoryId && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: '#000000' }}>{t.chooseModel}</h3>
                    <div className="grid grid-cols-3 gap-2">
                      {galleryCategories?.find(c => c.id === selectedProductForCustom.galleryCategoryId)?.images.map((img, idx) => (
                        <button 
                          key={idx}
                          onClick={() => setCustomCakeSelections({...customCakeSelections, galleryImage: img})}
                          className={cn(
                            "aspect-square rounded-xl overflow-hidden border-2 transition-all",
                            customCakeSelections.galleryImage === img ? "border-blue-500 scale-95 ring-4 ring-blue-500/20" : "border-transparent"
                          )}
                        >
                          <img src={img} alt={`Modelo ${idx + 1}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Size Selection */}
                <div className="space-y-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: '#000000' }}>{t.chooseSize}</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {settings.customCakeOptions?.sizes.map((size, idx) => (
                      <button 
                        key={idx}
                        onClick={() => setCustomCakeSelections({...customCakeSelections, size})}
                        className={cn(
                          "p-3 rounded-xl border-2 font-bold transition-all",
                          customCakeSelections.size === size 
                            ? "bg-white border-blue-500 text-blue-600 shadow-md" 
                            : "bg-white/50 border-transparent text-black"
                        )}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dough Selection */}
                <div className="space-y-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: '#000000' }}>{t.chooseDough}</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {settings.customCakeOptions?.doughs.map((dough, idx) => (
                      <button 
                        key={idx}
                        onClick={() => setCustomCakeSelections({...customCakeSelections, dough})}
                        className={cn(
                          "p-3 rounded-xl border-2 font-bold transition-all",
                          customCakeSelections.dough === dough 
                            ? "bg-white border-blue-500 text-blue-600 shadow-md" 
                            : "bg-white/50 border-transparent text-black"
                        )}
                      >
                        {dough}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filling Selection */}
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: '#000000' }}>{t.chooseFillings}</h3>
                    <span className="text-[10px] bg-blue-100 text-blue-600 px-2 py-1 rounded-full font-bold">
                      Máx: {settings.customCakeOptions?.fillingLimit || 2}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {settings.customCakeOptions?.fillings.map((filling, idx) => {
                      const isSelected = customCakeSelections.fillings.includes(filling);
                      return (
                        <button 
                          key={idx}
                          disabled={!isSelected && customCakeSelections.fillings.length >= (settings.customCakeOptions?.fillingLimit || 2)}
                          onClick={() => {
                            if (isSelected) {
                              setCustomCakeSelections({
                                ...customCakeSelections,
                                fillings: customCakeSelections.fillings.filter(f => f !== filling)
                              });
                            } else {
                              setCustomCakeSelections({
                                ...customCakeSelections,
                                fillings: [...customCakeSelections.fillings, filling]
                              });
                            }
                          }}
                          className={cn(
                            "p-3 rounded-xl border-2 font-bold transition-all text-left text-sm",
                            isSelected 
                              ? "bg-white border-blue-500 text-blue-600 shadow-md" 
                              : "bg-white/50 border-transparent text-black disabled:opacity-30"
                          )}
                        >
                          {filling}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Frosting Selection */}
                <div className="space-y-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: '#000000' }}>{t.chooseFrosting}</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {settings.customCakeOptions?.frostings.map((frosting, idx) => (
                      <button 
                        key={idx}
                        onClick={() => setCustomCakeSelections({...customCakeSelections, frosting})}
                        className={cn(
                          "p-3 rounded-xl border-2 font-bold transition-all",
                          customCakeSelections.frosting === frosting 
                            ? "bg-white border-blue-500 text-blue-600 shadow-md" 
                            : "bg-white/50 border-transparent text-black"
                        )}
                      >
                        {frosting}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Topo Selection */}
                {settings.customCakeOptions?.topos?.length > 0 && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: '#000000' }}>Topo do Bolo</h3>
                    <div className="grid grid-cols-2 gap-2">
                      {settings.customCakeOptions.topos.map((topo, idx) => (
                        <button 
                          key={idx}
                          onClick={() => setCustomCakeSelections({...customCakeSelections, topo})}
                          className={cn(
                            "p-3 rounded-xl border-2 font-bold transition-all",
                            customCakeSelections.topo === topo 
                              ? "bg-white border-blue-500 text-blue-600 shadow-md" 
                              : "bg-white/50 border-transparent text-black"
                          )}
                        >
                          {topo}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-6 bg-white/30 border-t border-gray-200">
                <button 
                  onClick={addCustomCakeToCart}
                  disabled={!customCakeSelections.size || !customCakeSelections.dough || customCakeSelections.fillings.length === 0 || !customCakeSelections.frosting}
                  className="w-full py-4 rounded-2xl text-white font-bold text-lg shadow-xl disabled:opacity-50 transition-transform active:scale-95"
                  style={{ backgroundColor: settings.primaryColor }}
                >
                  Adicionar ao Carrinho
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {selectedProductForDetails && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedProductForDetails(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-lg bg-[#ece6db] rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            >
              {/* Image Header */}
              <div className="relative w-full h-72 md:h-80 overflow-hidden bg-gray-200 shrink-0">
                <img 
                  src={selectedProductForDetails.image} 
                  alt={selectedProductForDetails.title} 
                  className="w-full h-full object-cover" 
                  referrerPolicy="no-referrer"
                />
                <button 
                  onClick={() => setSelectedProductForDetails(null)}
                  className="absolute top-4 right-4 w-9 h-9 bg-black/40 hover:bg-black/65 text-white rounded-full transition-all z-10 flex items-center justify-center shadow-lg active:scale-95"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Product Info Panel */}
              <div className="px-8 pt-8 pb-4 bg-[#ece6db] rounded-t-[2.5rem] -mt-8 relative z-10 overflow-y-auto space-y-6 custom-scrollbar flex-grow">
                <div>
                  <h2 className="text-3xl md:text-4xl font-serif font-bold text-gray-900 tracking-tight leading-tight">{selectedProductForDetails.title}</h2>
                </div>

                {/* Price Details Card */}
                <div className="bg-white/90 p-5 rounded-3xl shadow-sm border border-white/40 space-y-1">
                  <span className="text-[10px] font-sans font-bold text-gray-500 uppercase tracking-widest block">
                    {settings.language === 'en' ? 'PRICE DETAILS' : 'DETALHES DO PREÇO'}
                  </span>
                  <p className="text-2xl font-serif font-bold text-gray-900">
                    {selectedProductForDetails.priceType === 'consult' ? (
                      'Consultar Valor'
                    ) : (
                      `${selectedProductForDetails.priceType === 'starting' ? 'A partir de ' : ''}${currencySymbol} ${selectedProductForDetails.price.toFixed(2).replace('.', ',')}`
                    )}
                  </p>
                </div>

                {/* Description */}
                <div className="space-y-1.5 px-1">
                  <span className="text-[10px] font-sans font-bold text-gray-500 uppercase tracking-widest block">
                    {settings.language === 'en' ? 'PRODUCT DESCRIPTION' : 'DESCRIÇÃO DO PRODUTO'}
                  </span>
                  <p className="text-sm text-gray-700 leading-relaxed font-sans">
                    {selectedProductForDetails.description || 'Nenhuma descrição fornecida.'}
                  </p>
                </div>

                {/* Quantity Selector Box */}
                <div className="bg-white/90 p-5 rounded-3xl shadow-sm border border-white/40 flex items-center justify-between">
                  <span className="text-[10px] font-sans font-bold text-gray-700 uppercase tracking-widest">
                    {settings.language === 'en' ? 'QUANTITY' : 'QUANTIDADE'}
                  </span>
                  <div className="flex items-center gap-4">
                    <button 
                      onClick={() => setDetailsQuantity(prev => Math.max(1, prev - 1))}
                      className="w-10 h-10 rounded-full bg-white flex items-center justify-center shadow-md border border-gray-100 text-gray-900 hover:bg-gray-50 active:scale-90 transition-transform"
                    >
                      <Minus size={16} />
                    </button>
                    <span className="font-bold text-lg text-gray-900 w-6 text-center">{detailsQuantity}</span>
                    <button 
                      onClick={() => setDetailsQuantity(prev => prev + 1)}
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white shadow-md active:scale-90 transition-transform hover:brightness-110"
                      style={{ backgroundColor: settings.primaryColor }}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="p-6 bg-white/20 backdrop-blur-md border-t border-gray-200/50 flex items-center gap-4 shrink-0 px-8">
                <button 
                  onClick={() => setSelectedProductForDetails(null)}
                  className="px-6 py-4 rounded-2xl bg-white font-bold text-gray-800 hover:bg-gray-50 active:scale-95 transition-all text-sm shadow-md"
                >
                  {settings.language === 'en' ? 'Close' : 'Fechar'}
                </button>
                <button 
                  onClick={() => addDetailsToCart(selectedProductForDetails, detailsQuantity)}
                  className="flex-grow py-4 rounded-2xl text-white font-bold text-sm md:text-base shadow-xl transition-all active:scale-95 hover:brightness-110 flex items-center justify-center gap-2"
                  style={{ backgroundColor: settings.primaryColor }}
                >
                  <span>{settings.language === 'en' ? 'Add To Order' : 'Adicionar ao Pedido'}</span>
                  {selectedProductForDetails.priceType !== 'consult' && (
                    <span className="bg-white/20 px-2.5 py-0.5 rounded-lg text-xs font-semibold">
                      {currencySymbol} {(selectedProductForDetails.price * detailsQuantity).toFixed(2).replace('.', ',')}
                    </span>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
