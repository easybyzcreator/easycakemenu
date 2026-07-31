import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import { 
  collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, setDoc, 
  query, orderBy 
} from 'firebase/firestore';
import { Product, Order, Settings, Category, GalleryCategory } from '../types';
import { 
  Settings as SettingsIcon, Package, History, LogOut, Plus, Trash2, Edit2, 
  Save, X, Copy, CheckCircle2, Loader2, Layers, Image as ImageIcon,
  ArrowUp, ArrowDown, MessageCircle, Calendar, Printer, Cake, Eye, EyeOff,
  DollarSign, Coins
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { toast } from 'sonner';

export default function Admin({ settings, setSettings, setIsAdmin }: { 
  settings: Settings, 
  setSettings: React.Dispatch<React.SetStateAction<Settings>>,
  setIsAdmin: React.Dispatch<React.SetStateAction<boolean>>
}) {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [password, setPassword] = useState('');
  const [activeTab, setActiveTab] = useState<'settings' | 'menu' | 'orders' | 'categories' | 'custom-cake' | 'gallery'>('orders');
  
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [galleryCategories, setGalleryCategories] = useState<GalleryCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [isEditingProduct, setIsEditingProduct] = useState<Product | null>(null);
  const [newProduct, setNewProduct] = useState<Omit<Product, 'id'>>({
    title: '',
    description: '',
    price: 0,
    priceType: 'fixed',
    image: '',
    categoryId: '',
    isCustomCake: false,
    galleryCategoryId: '',
    isActive: true
  });
  const [priceInput, setPriceInput] = useState('');

  const [isEditingCategory, setIsEditingCategory] = useState<Category | null>(null);
  const [newCategory, setNewCategory] = useState({ title: '', order: 0 });

  const [copied, setCopied] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showBirthdaysOnly, setShowBirthdaysOnly] = useState(false);
  const [isEditingOrder, setIsEditingOrder] = useState<Order | null>(null);
  const [editOrderForm, setEditOrderForm] = useState<Partial<Order>>({});
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  const slugify = (text: string) => {
    return text
      .toString()
      .toLowerCase()
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '-')
      .replace(/[^\w-]+/g, '')
      .replace(/--+/g, '-');
  };

  const handleBrandNameChange = (name: string) => {
    setSettings(prev => ({
      ...prev,
      brandName: name,
      slug: slugify(name)
    }));
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    setLoading(true);

    const unsubProducts = onSnapshot(query(collection(db, 'produtos'), orderBy('title')), (snapshot) => {
      setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
      setLoading(false);
    });

    const unsubCategories = onSnapshot(query(collection(db, 'categorias'), orderBy('order', 'asc')), (snapshot) => {
      setCategories(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category)));
    });

    const unsubGallery = onSnapshot(collection(db, 'galerias'), (snapshot) => {
      if (snapshot.empty && settings?.galleryCategories && settings.galleryCategories.length > 0) {
        setGalleryCategories(settings.galleryCategories);
      } else {
        setGalleryCategories(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GalleryCategory)));
      }
    });

    const unsubOrders = onSnapshot(query(collection(db, 'pedidos'), orderBy('createdAt', 'desc')), (snapshot) => {
      setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
    });

    return () => {
      unsubProducts();
      unsubCategories();
      unsubGallery();
      unsubOrders();
    };
  }, [isLoggedIn]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const correctPassword = settings?.adminPassword || 'admin123';
    if (password === correctPassword) {
      setIsLoggedIn(true);
    } else {
      alert('Senha incorreta!');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, callback: (base64: string) => void, isGallery: boolean = false) => {
    const file = e.target.files?.[0];
    if (file) {
      // Compress image if it's too large
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.src = reader.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          
          // Max dimensions - smaller for gallery to save space in Firestore
          const MAX_WIDTH = isGallery ? 800 : 1200;
          const MAX_HEIGHT = isGallery ? 800 : 1200;
          
          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          
          // Quality 0.7 for good balance, 0.5 for gallery
          const compressedBase64 = canvas.toDataURL('image/jpeg', isGallery ? 0.5 : 0.7);
          callback(compressedBase64);
        };
      };
      reader.readAsDataURL(file);
    }
  };

  const saveSettings = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Timeout')), 10000)
      );
      
      // Clean up galleryCategories from settings to keep it light
      const settingsToSave = { ...settings };
      delete settingsToSave.galleryCategories;

      await Promise.race([
        setDoc(doc(db, 'configuracoes', 'geral'), settingsToSave),
        timeoutPromise
      ]);
      
      toast.success('Configurações salvas com sucesso!');
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error('Erro ao salvar configurações:', err);
      toast.error('Erro ao salvar configurações. Verifique sua conexão ou o tamanho das imagens.');
    } finally {
      setTimeout(() => setIsSaving(false), 500);
    }
  };

  const saveGallery = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      // Save each gallery category as a separate document
      const savePromises = galleryCategories.map(cat => 
        setDoc(doc(db, 'galerias', cat.id), cat)
      );
      
      await Promise.all(savePromises);
      
      toast.success('Galeria salva com sucesso!');
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error('Erro ao salvar galeria:', err);
      toast.error('Erro ao salvar galeria. Verifique sua conexão ou o tamanho das imagens.');
    } finally {
      setTimeout(() => setIsSaving(false), 500);
    }
  };

  const deleteGalleryCategory = async (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Excluir Galeria',
      message: 'Tem certeza que deseja excluir esta galeria e todas as suas imagens?',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'galerias', id));
          setGalleryCategories(prev => prev.filter(c => c.id !== id));
          toast.success('Galeria excluída com sucesso!');
        } catch (err) {
          toast.error('Erro ao excluir galeria.');
        }
      }
    });
  };

  const handlePriceChange = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (!digits) {
      setPriceInput('0,00');
      setNewProduct(prev => ({ ...prev, price: 0 }));
      return;
    }
    
    const numericValue = parseInt(digits) / 100;
    const formatted = numericValue.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    
    setPriceInput(formatted);
    setNewProduct(prev => ({ ...prev, price: numericValue }));
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!newProduct.title || !newProduct.categoryId) {
        toast.error(settings.language === 'en' ? 'Please fill in the title and category.' : 'Por favor, preencha o título e a categoria.');
        return;
      }

      if (isEditingProduct) {
        await updateDoc(doc(db, 'produtos', isEditingProduct.id), newProduct);
        setIsEditingProduct(null);
        toast.success(settings.language === 'en' ? 'Product updated successfully!' : 'Produto atualizado com sucesso!');
      } else {
        await addDoc(collection(db, 'produtos'), { ...newProduct, isActive: true });
        toast.success(settings.language === 'en' ? 'Product added successfully!' : 'Produto adicionado com sucesso!');
      }
      setNewProduct({ 
        title: '', 
        description: '', 
        price: 0, 
        priceType: 'fixed',
        image: '', 
        categoryId: '',
        isCustomCake: false,
        galleryCategoryId: '',
        isActive: true
      });
      setPriceInput('');
    } catch (err) {
      toast.error(settings.language === 'en' ? 'Error saving product.' : 'Erro ao salvar produto.');
    }
  };

  const toggleProductStatus = async (product: Product) => {
    try {
      await updateDoc(doc(db, 'produtos', product.id), {
        isActive: product.isActive === false ? true : false
      });
    } catch (err) {
      alert('Erro ao alterar status do produto.');
    }
  };

  const moveCategory = async (id: string, direction: 'up' | 'down') => {
    const index = categories.findIndex(c => c.id === id);
    if (index === -1) return;
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === categories.length - 1) return;

    const otherIndex = direction === 'up' ? index - 1 : index + 1;
    const current = categories[index];
    const other = categories[otherIndex];

    const currentOrder = current.order ?? index;
    const otherOrder = other.order ?? otherIndex;

    let newCurrentOrder = otherOrder;
    let newOtherOrder = currentOrder;

    if (newCurrentOrder === newOtherOrder) {
      if (direction === 'up') {
        newCurrentOrder = newOtherOrder - 1;
      } else {
        newCurrentOrder = newOtherOrder + 1;
      }
    }

    await updateDoc(doc(db, 'categorias', current.id), { order: newCurrentOrder });
    await updateDoc(doc(db, 'categorias', other.id), { order: newOtherOrder });
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      console.log('Tentando salvar categoria:', newCategory);
      if (!newCategory.title) {
        toast.error(settings.language === 'en' ? 'Please fill in the category title.' : 'Por favor, preencha o título da categoria.');
        return;
      }

      if (isEditingCategory) {
        await updateDoc(doc(db, 'categorias', isEditingCategory.id), { title: newCategory.title });
        setIsEditingCategory(null);
        toast.success(settings.language === 'en' ? 'Category updated successfully!' : 'Categoria atualizada com sucesso!');
      } else {
        const maxOrder = categories.reduce((max, c) => Math.max(max, c.order || 0), 0);
        await addDoc(collection(db, 'categorias'), {
          title: newCategory.title,
          order: maxOrder + 1
        });
        toast.success(settings.language === 'en' ? 'Category added successfully!' : 'Categoria adicionada com sucesso!');
      }
      setNewCategory({ title: '', order: 0 });
    } catch (err) {
      console.error('Erro ao salvar categoria:', err);
      toast.error(settings.language === 'en' ? 'Error saving category. Check console for details.' : 'Erro ao salvar categoria. Verifique o console para detalhes.');
    }
  };

  const deleteProduct = async (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Excluir Produto',
      message: 'Deseja realmente excluir este produto? Esta ação não pode ser desfeita.',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'produtos', id));
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
          alert('Erro ao excluir produto.');
        }
      }
    });
  };

  const deleteCategory = async (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Excluir Categoria',
      message: 'Deseja realmente excluir esta categoria? Todos os produtos vinculados a ela ficarão sem categoria.',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'categorias', id));
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
          alert('Erro ao excluir categoria.');
        }
      }
    });
  };

  const deleteOrder = async (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Excluir Pedido',
      message: 'Deseja realmente excluir este pedido do histórico?',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'pedidos', id));
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
          alert('Erro ao excluir pedido.');
        }
      }
    });
  };

  const handleEditOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditingOrder) return;
    try {
      await updateDoc(doc(db, 'pedidos', isEditingOrder.id), editOrderForm);
      setIsEditingOrder(null);
    } catch (err) {
      alert('Erro ao atualizar pedido.');
    }
  };

  const copyLink = () => {
    const url = `${window.location.origin}/?slug=${settings?.slug || 'easy-menu'}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const printOrder = (order: Order) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const dateStr = order.createdAt?.toDate ? order.createdAt.toDate().toLocaleString('pt-BR') : 'N/A';
    
    let itemsHtml = order.items.map(item => `
      <div style="display: flex; justify-content: space-between; border-bottom: 1px dashed #ccc; padding: 4px 0;">
        <span>${item.quantity}x ${item.title}</span>
        <span>R$ ${(item.price * item.quantity).toFixed(2).replace('.', ',')}</span>
      </div>
      ${item.customOptions ? `
        <div style="font-size: 10px; color: #666; margin-left: 10px; margin-bottom: 4px;">
          ${item.customOptions.size ? `<div>Tamanho: ${item.customOptions.size}</div>` : ''}
          ${item.customOptions.dough ? `<div>Massa: ${item.customOptions.dough}</div>` : ''}
          ${item.customOptions.fillings ? `<div>Recheios: ${item.customOptions.fillings.join(', ')}</div>` : ''}
          ${item.customOptions.frosting ? `<div>Cobertura: ${item.customOptions.frosting}</div>` : ''}
        </div>
      ` : ''}
    `).join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>Comanda - ${order.customerName}</title>
          <style>
            body { font-family: 'Courier New', Courier, monospace; width: 80mm; padding: 5mm; margin: 0; }
            .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 10px; }
            .section { margin-bottom: 10px; }
            .label { font-weight: bold; font-size: 12px; }
            .value { font-size: 12px; }
            .total { text-align: right; font-weight: bold; font-size: 16px; border-top: 2px solid #000; padding-top: 10px; margin-top: 10px; }
            @media print { body { width: 80mm; } }
          </style>
        </head>
        <body>
          <div class="header">
            <h2 style="margin: 0;">${settings.brandName}</h2>
            <p style="margin: 5px 0; font-size: 10px;">${dateStr}</p>
          </div>
          <div class="section">
            <div class="label">CLIENTE:</div>
            <div class="value">${order.customerName}</div>
          </div>
          <div class="section">
            <div class="label">TELEFONE:</div>
            <div class="value">${order.phone}</div>
          </div>
          <div class="section">
            <div class="label">ENDEREÇO:</div>
            <div class="value">${order.address}</div>
          </div>
          ${order.birthday ? `
          <div class="section">
            <div class="label">ANIVERSÁRIO:</div>
            <div class="value">${order.birthday}</div>
          </div>
          ` : ''}
          <div class="section">
            <div class="label">ITENS:</div>
            <div style="margin-top: 5px;">${itemsHtml}</div>
          </div>
          ${order.observation ? `
          <div class="section">
            <div class="label">OBSERVAÇÃO:</div>
            <div class="value" style="font-style: italic;">${order.observation}</div>
          </div>
          ` : ''}
          <div class="total">
            TOTAL: R$ ${order.total.toFixed(2).replace('.', ',')}
          </div>
          <script>
            window.onload = () => {
              window.print();
              window.onafterprint = () => window.close();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const isBirthdayThisWeek = (birthdayStr: string) => {
    if (!birthdayStr) return false;
    
    // Expected format: DD/MM or DD/MM/YYYY
    const parts = birthdayStr.split('/');
    if (parts.length < 2) return false;
    
    const day = parseInt(parts[0]);
    const month = parseInt(parts[1]) - 1; // 0-indexed
    
    const today = new Date();
    const currentYear = today.getFullYear();
    
    // Check for this year
    const bdayThisYear = new Date(currentYear, month, day);
    const diffTime = bdayThisYear.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    // Also check if it was a few days ago but within the 7-day window starting from today
    // Actually, "next 7 days" usually means today + 6
    if (diffDays >= 0 && diffDays < 7) return true;
    
    // If birthday passed this year, check next year (for late December cases)
    const bdayNextYear = new Date(currentYear + 1, month, day);
    const diffTimeNext = bdayNextYear.getTime() - today.getTime();
    const diffDaysNext = Math.ceil(diffTimeNext / (1000 * 60 * 60 * 24));
    
    return diffDaysNext >= 0 && diffDaysNext < 7;
  };

  const filteredOrders = orders.filter(order => {
    const matchesSearch = order.customerName.toLowerCase().includes(orderSearch.toLowerCase());
    
    let matchesDate = true;
    if (startDate || endDate) {
      const orderDate = order.createdAt?.toDate ? order.createdAt.toDate() : null;
      if (orderDate) {
        orderDate.setHours(0, 0, 0, 0);
        if (startDate) {
          const start = new Date(startDate);
          start.setHours(0, 0, 0, 0);
          if (orderDate < start) matchesDate = false;
        }
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(0, 0, 0, 0);
          if (orderDate > end) matchesDate = false;
        }
      } else {
        matchesDate = false;
      }
    }
    
    let matchesBirthday = true;
    if (showBirthdaysOnly) {
      matchesBirthday = isBirthdayThisWeek(order.birthday);
    }
    
    return matchesSearch && matchesDate && matchesBirthday;
  }).sort((a, b) => {
    // Sort by pickupDate if available, otherwise by createdAt
    const parseDate = (d: string) => {
      if (!d || !d.includes('/')) return '9999-12-31';
      const [day, month, year] = d.split('/');
      return `${year}-${month}-${day}`;
    };
    
    const dateA = parseDate(a.pickupDate || '');
    const dateB = parseDate(b.pickupDate || '');
    
    if (dateA !== dateB) {
      return dateA.localeCompare(dateB);
    }
    
    const timeA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0;
    const timeB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0;
    return timeB - timeA;
  });

  const currencySymbol = settings?.language === 'en' ? '$' : 'R$';

  if (!isLoggedIn) {
    return (
      <div className="flex-grow flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass p-8 rounded-3xl w-full max-w-md shadow-2xl"
        >
          <div className="flex flex-col items-center mb-8">
            <div className="h-24 w-24 flex items-center justify-center mb-4 rounded-full overflow-hidden border-2 border-white shadow-md bg-white">
              <img src={settings?.logo} alt="Logo" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            </div>
            <h1 className="text-2xl font-serif font-bold opacity-90">Painel adm - Easy menu</h1>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <input 
              type="password" 
              placeholder="Senha de acesso"
              className="w-full p-4 rounded-xl border border-gray-300 focus:ring-2 outline-none"
              style={{ '--tw-ring-color': settings?.primaryColor || '#865d39' } as any}
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
            <button 
              type="submit"
              className="w-full py-4 rounded-xl text-white font-bold text-lg shadow-lg"
              style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
            >
              Entrar
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex-grow flex flex-col md:flex-row">
      <div className="w-full md:w-64 glass border-r border-white/20 p-6 flex flex-col gap-8">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 flex items-center justify-center rounded-full overflow-hidden border border-white/50 bg-white shadow-sm">
            <img src={settings?.logo} alt="Logo" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <span className="font-serif font-bold text-lg opacity-90">{settings?.brandName || 'Easy Cake Menu'}</span>
        </div>
        
        <nav className="flex flex-col gap-2">
          <button 
            onClick={() => setActiveTab('orders')}
            className={cn(
              "flex items-center gap-3 p-3 rounded-xl transition-all",
              activeTab === 'orders' ? "text-white shadow-lg" : "hover:bg-white/30"
            )}
            style={activeTab === 'orders' ? { backgroundColor: settings?.primaryColor || '#865d39' } : {}}
          >
            <History size={20} /> Histórico de Pedidos
          </button>
          <button 
            onClick={() => setActiveTab('categories')}
            className={cn(
              "flex items-center gap-3 p-3 rounded-xl transition-all",
              activeTab === 'categories' ? "text-white shadow-lg" : "hover:bg-white/30"
            )}
            style={activeTab === 'categories' ? { backgroundColor: settings?.primaryColor || '#865d39' } : {}}
          >
            <Layers size={20} /> Categorias
          </button>
          <button 
            onClick={() => setActiveTab('menu')}
            className={cn(
              "flex items-center gap-3 p-3 rounded-xl transition-all",
              activeTab === 'menu' ? "text-white shadow-lg" : "hover:bg-white/30"
            )}
            style={activeTab === 'menu' ? { backgroundColor: settings?.primaryColor || '#865d39' } : {}}
          >
            <Package size={20} /> Gerenciar Cardápio
          </button>
          <button 
            onClick={() => setActiveTab('custom-cake')}
            className={cn(
              "flex items-center gap-3 p-3 rounded-xl transition-all",
              activeTab === 'custom-cake' ? "text-white shadow-lg" : "hover:bg-white/30"
            )}
            style={activeTab === 'custom-cake' ? { backgroundColor: settings?.primaryColor || '#865d39' } : {}}
          >
            <Plus size={20} /> Opções de Bolos
          </button>
          <button 
            onClick={() => setActiveTab('gallery')}
            className={cn(
              "flex items-center gap-3 p-3 rounded-xl transition-all",
              activeTab === 'gallery' ? "text-white shadow-lg" : "hover:bg-white/30"
            )}
            style={activeTab === 'gallery' ? { backgroundColor: settings?.primaryColor || '#865d39' } : {}}
          >
            <ImageIcon size={20} /> Galeria d Imagens
          </button>
          <button 
            onClick={() => setActiveTab('settings')}
            className={cn(
              "flex items-center gap-3 p-3 rounded-xl transition-all",
              activeTab === 'settings' ? "text-white shadow-lg" : "hover:bg-white/30"
            )}
            style={activeTab === 'settings' ? { backgroundColor: settings?.primaryColor || '#865d39' } : {}}
          >
            <SettingsIcon size={20} /> Configurações
          </button>
        </nav>

        <button 
          onClick={() => {
            setIsLoggedIn(false);
            setIsAdmin(false);
            window.history.pushState({}, '', '/');
          }}
          className="mt-auto flex items-center gap-3 p-3 rounded-xl hover:bg-red-50 text-red-600 transition-all font-bold"
        >
          <LogOut size={20} /> Sair
        </button>
      </div>

      <main className="flex-grow p-6 md:p-10 overflow-y-auto">
        {activeTab === 'settings' && (
          <div className="max-w-3xl space-y-8">
            <h2 className="text-3xl font-serif font-bold">Configure seu app</h2>
            
            <div className="glass p-6 rounded-2xl space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">faça o upload do seu logo</label>
                  <div className="flex items-center gap-4">
                    <div className="w-20 h-20 rounded-full bg-white p-1 border border-gray-200 flex items-center justify-center overflow-hidden shadow-sm">
                      <img src={settings?.logo} alt="Preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <input 
                        type="file" 
                        id="logo-upload"
                        accept="image/*"
                        onChange={e => handleFileChange(e, (b64) => setSettings({...settings, logo: b64}))}
                        className="hidden"
                      />
                      <div className="flex gap-2">
                        <label 
                          htmlFor="logo-upload"
                          className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs font-bold cursor-pointer hover:bg-gray-50 transition-colors text-black"
                        >
                          Selecionar Imagem
                        </label>
                        <button
                          type="button"
                          onClick={() => setSettings({...settings, logo: 'https://i.ibb.co/4ZxzxM8p/easycakemenu.png'})}
                          className="px-4 py-2 bg-red-50 text-red-600 border border-red-100 rounded-lg text-xs font-bold hover:bg-red-100 transition-colors"
                        >
                          Remover Logo
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Cor Primária</label>
                  <div className="flex items-center gap-3">
                    <input 
                      type="color" 
                      value={settings?.primaryColor || '#865d39'}
                      onChange={e => setSettings({...settings, primaryColor: e.target.value})}
                      className="w-12 h-12 p-1 rounded-lg cursor-pointer border border-gray-200"
                    />
                    <input 
                      type="text" 
                      className="flex-grow p-3 rounded-xl border border-gray-300 font-mono text-sm bg-white/50"
                      value={settings?.primaryColor || ''}
                      onChange={e => setSettings({...settings, primaryColor: e.target.value})}
                      placeholder="#000000"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Cor do Efeito Glass</label>
                  <div className="flex items-center gap-3">
                    <input 
                      type="color" 
                      value={settings?.glassColor?.startsWith('#') ? settings.glassColor : '#ffffff'}
                      onChange={e => setSettings(prev => ({...prev, glassColor: e.target.value}))}
                      className="w-12 h-12 p-1 rounded-lg cursor-pointer border border-gray-200"
                    />
                    <input 
                      type="text" 
                      className="flex-grow p-3 rounded-xl border border-gray-300 font-mono text-sm bg-white/50"
                      value={settings?.glassColor || ''}
                      onChange={e => setSettings(prev => ({...prev, glassColor: e.target.value}))}
                      placeholder="Ex: rgba(255, 255, 255, 0.4)"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Cor da Fonte (Textos)</label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSettings({...settings, textColor: '#000000'})}
                      className={cn(
                        "flex-1 py-3 rounded-xl border-2 transition-all font-bold",
                        settings?.textColor === '#000000' || !settings?.textColor
                          ? "bg-black text-white border-black shadow-md"
                          : "bg-white text-black border-gray-200 hover:border-black"
                      )}
                    >
                      Preto
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettings({...settings, textColor: '#ffffff'})}
                      className={cn(
                        "flex-1 py-3 rounded-xl border-2 transition-all font-bold",
                        settings?.textColor === '#ffffff'
                          ? "bg-white text-black border-white shadow-md ring-2 ring-black/10"
                          : "bg-black text-white border-gray-800 hover:border-white"
                      )}
                    >
                      Branco
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Slogan do App</label>
                  <input 
                    type="text" 
                    className="w-full p-3 rounded-xl border border-gray-300"
                    value={settings?.slogan || ''}
                    onChange={e => setSettings({...settings, slogan: e.target.value})}
                    placeholder="Ex: O sabor que você merece..."
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Mensagem Final WhatsApp</label>
                  <textarea 
                    rows={2}
                    className="w-full p-3 rounded-xl border border-gray-300"
                    value={settings?.whatsappClosingMessage || ''}
                    onChange={e => setSettings({...settings, whatsappClosingMessage: e.target.value})}
                    placeholder="Ex: Obrigada pelo pedido..."
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold uppercase opacity-60">Imagem de Fundo do App</label>
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-32 h-20 rounded-xl bg-white border border-gray-200 flex items-center justify-center overflow-hidden shadow-sm">
                      {settings?.backgroundImage ? (
                        <img 
                          key={settings.backgroundImage}
                          src={settings.backgroundImage} 
                          alt="Background Preview" 
                          className="w-full h-full object-cover" 
                          referrerPolicy="no-referrer" 
                        />
                      ) : (
                        <div className="text-[10px] text-gray-400 font-bold uppercase">Sem fundo</div>
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      <input 
                        type="file" 
                        id="bg-upload"
                        accept="image/*"
                        onChange={e => handleFileChange(e, (b64) => setSettings(prev => ({...prev, backgroundImage: b64})))}
                        className="hidden"
                      />
                      <label 
                        htmlFor="bg-upload"
                        className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs font-bold cursor-pointer hover:bg-gray-50 transition-colors text-black"
                      >
                        Fazer Upload
                      </label>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase opacity-40">Ou cole o link da imagem direta</label>
                    <input 
                      type="text" 
                      className="w-full p-3 rounded-xl border border-gray-300 text-sm"
                      value={settings?.backgroundImage?.startsWith('data:image/') ? '' : (settings?.backgroundImage || '')}
                      onChange={e => setSettings(prev => ({...prev, backgroundImage: e.target.value}))}
                      placeholder="https://exemplo.com/imagem.jpg"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Nome da Marca</label>
                  <input 
                    type="text" 
                    className="w-full p-3 rounded-xl border border-gray-300"
                    value={settings?.brandName || ''}
                    onChange={e => handleBrandNameChange(e.target.value)}
                    placeholder="Ex: Easy Cake Menu"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Slug da Loja (URL)</label>
                  <input 
                    type="text" 
                    className="w-full p-3 rounded-xl border border-gray-300 bg-gray-50"
                    value={settings?.slug || ''}
                    onChange={e => setSettings({...settings, slug: slugify(e.target.value)})}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">WhatsApp</label>
                  <div className="flex gap-2">
                    <select 
                      className="p-3 rounded-xl border border-gray-300 bg-white font-bold"
                      value={settings?.whatsappCountryCode || '+55'}
                      onChange={e => setSettings({...settings, whatsappCountryCode: e.target.value})}
                    >
                      <option value="+55">+55 (BR)</option>
                      <option value="+1">+1 (US)</option>
                    </select>
                    <input 
                      type="text" 
                      className="flex-grow p-3 rounded-xl border border-gray-300"
                      value={settings?.whatsappNumber || ''}
                      onChange={e => {
                        let val = e.target.value.replace(/\D/g, '');
                        const countryCode = settings?.whatsappCountryCode || '+55';
                        
                        if (countryCode === '+55') {
                          if (val.length > 11) val = val.slice(0, 11);
                          if (val.length > 7) val = `(${val.slice(0, 2)}) ${val.slice(2, 7)}-${val.slice(7)}`;
                          else if (val.length > 2) val = `(${val.slice(0, 2)}) ${val.slice(2)}`;
                        } else {
                          if (val.length > 10) val = val.slice(0, 10);
                          if (val.length > 6) val = `(${val.slice(0, 3)}) ${val.slice(3, 6)}-${val.slice(6)}`;
                          else if (val.length > 3) val = `(${val.slice(0, 3)}) ${val.slice(3)}`;
                        }
                        
                        setSettings({...settings, whatsappNumber: val});
                      }}
                      placeholder={settings?.whatsappCountryCode === '+1' ? '(999) 999-9999' : '(99) 99999-9999'}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Senha do Painel Adm</label>
                  <input 
                    type="text" 
                    className="w-full p-3 rounded-xl border border-gray-300"
                    value={settings?.adminPassword || ''}
                    onChange={e => setSettings({...settings, adminPassword: e.target.value})}
                    placeholder="admin123"
                  />
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-gray-100">
                <h3 className="text-xl font-serif font-bold">Idioma e Checkout</h3>
                
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Idioma do Cardápio (Cliente)</label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSettings({...settings, language: 'pt'})}
                      className={cn(
                        "flex-1 py-3 rounded-xl border-2 transition-all font-bold",
                        settings?.language === 'pt' || !settings?.language
                          ? "bg-blue-600 text-white border-blue-600 shadow-md"
                          : "bg-white text-blue-600 border-gray-200 hover:border-blue-600"
                      )}
                    >
                      Português (PT)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettings({...settings, language: 'en'})}
                      className={cn(
                        "flex-1 py-3 rounded-xl border-2 transition-all font-bold",
                        settings?.language === 'en'
                          ? "bg-blue-600 text-white border-blue-600 shadow-md"
                          : "bg-white text-blue-600 border-gray-200 hover:border-blue-600"
                      )}
                    >
                      Inglês (EN)
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Título do Checkout (Abaixo de "Detalhes do Pedido")</label>
                  <textarea 
                    rows={2}
                    className="w-full p-3 rounded-xl border border-gray-300"
                    value={settings?.checkoutTitle || ''}
                    onChange={e => setSettings({...settings, checkoutTitle: e.target.value})}
                    placeholder="Ex: Ficamos muito felizes com seu pedido!..."
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3 p-4 bg-white/50 rounded-2xl border border-gray-100">
                    <label className="text-xs font-bold uppercase opacity-60">Bloco Informativo 1</label>
                    <input 
                      type="text" 
                      className="w-full p-2 rounded-lg border border-gray-200 text-sm font-bold"
                      value={settings?.infoBlock1Title || ''}
                      onChange={e => setSettings({...settings, infoBlock1Title: e.target.value})}
                      placeholder="Título (Ex: CONFIRMAÇÃO DO PEDIDO)"
                    />
                    <textarea 
                      rows={3}
                      className="w-full p-2 rounded-lg border border-gray-200 text-sm"
                      value={settings?.infoBlock1Text || ''}
                      onChange={e => setSettings({...settings, infoBlock1Text: e.target.value})}
                      placeholder="Texto informativo..."
                    />
                  </div>
                  <div className="space-y-3 p-4 bg-white/50 rounded-2xl border border-gray-100">
                    <label className="text-xs font-bold uppercase opacity-60">Bloco Informativo 2</label>
                    <input 
                      type="text" 
                      className="w-full p-2 rounded-lg border border-gray-200 text-sm font-bold"
                      value={settings?.infoBlock2Title || ''}
                      onChange={e => setSettings({...settings, infoBlock2Title: e.target.value})}
                      placeholder="Título (Ex: RETIRADA NO LOCAL)"
                    />
                    <textarea 
                      rows={3}
                      className="w-full p-2 rounded-lg border border-gray-200 text-sm"
                      value={settings?.infoBlock2Text || ''}
                      onChange={e => setSettings({...settings, infoBlock2Text: e.target.value})}
                      placeholder="Texto informativo..."
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4 pt-6 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-serif font-bold">Tela de Boas-Vindas (Apresentação)</h3>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold uppercase tracking-wider opacity-60">
                      {settings?.welcomeActive ? 'ATIVA' : 'DESATIVADA'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSettings(prev => ({ ...prev, welcomeActive: !prev.welcomeActive }))}
                      className={cn(
                        "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
                        settings?.welcomeActive ? "bg-blue-600" : "bg-gray-200"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                          settings?.welcomeActive ? "translate-x-6" : "translate-x-1"
                        )}
                      />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase opacity-60">Título Principal</label>
                    <input 
                      type="text" 
                      className="w-full p-3 rounded-xl border border-gray-300 bg-white"
                      value={settings?.welcomeTitle || ''}
                      onChange={e => setSettings({...settings, welcomeTitle: e.target.value})}
                      placeholder="Ex: Easy Plate Menu"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase opacity-60">Texto do Botão</label>
                    <input 
                      type="text" 
                      className="w-full p-3 rounded-xl border border-gray-300 bg-white"
                      value={settings?.welcomeButtonText || ''}
                      onChange={e => setSettings({...settings, welcomeButtonText: e.target.value})}
                      placeholder="Ex: Start my experience"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase opacity-60">Subtítulo Prato/Frase Cursiva</label>
                  <input 
                    type="text" 
                    className="w-full p-3 rounded-xl border border-gray-300 bg-white"
                    value={settings?.welcomeSubtitle || ''}
                    onChange={e => setSettings({...settings, welcomeSubtitle: e.target.value})}
                    placeholder="Ex: Cardápio Digital Interativo"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase opacity-60">Texto de Apresentação (Pequeno)</label>
                  <textarea 
                    rows={3}
                    className="w-full p-3 rounded-xl border border-gray-300 bg-white"
                    value={settings?.welcomeDescription || ''}
                    onChange={e => setSettings({...settings, welcomeDescription: e.target.value})}
                    placeholder="Ex: Explore nossas demonstrações e veja como o seu cardápio pode ser moderno..."
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase opacity-60">Texto Inferior (Rodapé)</label>
                  <input 
                    type="text" 
                    className="w-full p-3 rounded-xl border border-gray-300 bg-white"
                    value={settings?.welcomeFooterText || ''}
                    onChange={e => setSettings({...settings, welcomeFooterText: e.target.value})}
                    placeholder="Ex: TECNOLOGIA PARA O SEU NEGÓCIO"
                  />
                </div>
              </div>

              <div className="glass rounded-3xl p-8 space-y-4">
                <div className="space-y-1">
                  <h3 className="text-2xl font-serif font-medium" style={{ color: settings?.textColor || 'inherit' }}>Seu Cardápio Digital está Online!</h3>
                  <p className="opacity-40 text-sm" style={{ color: settings?.textColor || 'inherit' }}>Compartilhe o link abaixo com seus clientes:</p>
                </div>
                
                <div className="flex flex-col md:flex-row items-center gap-4">
                  <div className="flex-grow w-full glass p-4 rounded-2xl font-mono text-sm break-all border border-white/10" style={{ color: settings?.textColor || 'inherit' }}>
                    {`${window.location.origin}/?slug=${settings?.slug || 'easy-cake-menu'}`}
                  </div>
                  <button 
                    onClick={copyLink}
                    className="whitespace-nowrap font-bold transition-colors uppercase tracking-wider text-sm p-2"
                    style={{ color: settings?.primaryColor || '#865d39' }}
                  >
                    {copied ? 'COPIADO!' : 'COPIAR LINK'}
                  </button>
                </div>
              </div>

              <div className="flex gap-4 pt-4 items-center">
                <button 
                  onClick={saveSettings}
                  disabled={isSaving}
                  className="flex items-center gap-2 px-8 py-3 rounded-xl text-white font-bold shadow-lg disabled:opacity-50"
                  style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
                >
                  {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />}
                  Salvar Alterações
                </button>
                <AnimatePresence>
                  {saveSuccess && (
                    <motion.span 
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      className="text-green-600 font-bold flex items-center gap-1"
                    >
                      <CheckCircle2 size={16} /> Salvo com sucesso!
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'custom-cake' && (
          <div className="max-w-4xl space-y-8">
            <h2 className="text-3xl font-serif font-bold">Opções de Bolos Personalizados</h2>
            <div className="glass p-6 rounded-2xl space-y-8">
              {/* Sizes */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold uppercase opacity-60">Tamanhos / Fatias / Peso</h3>
                  <button 
                    onClick={() => setSettings({
                      ...settings, 
                      customCakeOptions: {
                        ...settings.customCakeOptions!,
                        sizes: [...settings.customCakeOptions!.sizes, '']
                      }
                    })}
                    className="p-2 rounded-lg bg-blue-50 text-blue-600"
                  >
                    <Plus size={18} />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {settings.customCakeOptions?.sizes.map((size, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input 
                        type="text"
                        className="flex-grow p-3 rounded-xl border border-gray-300"
                        value={size}
                        onChange={e => {
                          const newSizes = [...settings.customCakeOptions!.sizes];
                          newSizes[idx] = e.target.value;
                          setSettings({...settings, customCakeOptions: {...settings.customCakeOptions!, sizes: newSizes}});
                        }}
                        placeholder="Ex: 7 inch - 15 a 20 fatias"
                      />
                      <button 
                        onClick={() => {
                          const newSizes = settings.customCakeOptions!.sizes.filter((_, i) => i !== idx);
                          setSettings({...settings, customCakeOptions: {...settings.customCakeOptions!, sizes: newSizes}});
                        }}
                        className="p-3 rounded-xl bg-red-50 text-red-600"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Doughs */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold uppercase opacity-60">Tipos de Massa</h3>
                  <button 
                    onClick={() => setSettings({
                      ...settings, 
                      customCakeOptions: {
                        ...settings.customCakeOptions!,
                        doughs: [...settings.customCakeOptions!.doughs, '']
                      }
                    })}
                    className="p-2 rounded-lg bg-blue-50 text-blue-600"
                  >
                    <Plus size={18} />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {settings.customCakeOptions?.doughs.map((dough, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input 
                        type="text"
                        className="flex-grow p-3 rounded-xl border border-gray-300"
                        value={dough}
                        onChange={e => {
                          const newDoughs = [...settings.customCakeOptions!.doughs];
                          newDoughs[idx] = e.target.value;
                          setSettings({...settings, customCakeOptions: {...settings.customCakeOptions!, doughs: newDoughs}});
                        }}
                        placeholder="Ex: Chocolate"
                      />
                      <button 
                        onClick={() => {
                          const newDoughs = settings.customCakeOptions!.doughs.filter((_, i) => i !== idx);
                          setSettings({...settings, customCakeOptions: {...settings.customCakeOptions!, doughs: newDoughs}});
                        }}
                        className="p-3 rounded-xl bg-red-50 text-red-600"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Fillings */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold uppercase opacity-60">Recheios</h3>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-400">Máximo de opções:</span>
                      <input 
                        type="number"
                        className="w-16 p-1 rounded border border-gray-300 text-center"
                        value={settings.customCakeOptions?.fillingLimit}
                        onChange={e => setSettings({...settings, customCakeOptions: {...settings.customCakeOptions!, fillingLimit: parseInt(e.target.value)}})}
                      />
                    </div>
                  </div>
                  <button 
                    onClick={() => setSettings({
                      ...settings, 
                      customCakeOptions: {
                        ...settings.customCakeOptions!,
                        fillings: [...settings.customCakeOptions!.fillings, '']
                      }
                    })}
                    className="p-2 rounded-lg bg-blue-50 text-blue-600"
                  >
                    <Plus size={18} />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {settings.customCakeOptions?.fillings.map((filling, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input 
                        type="text"
                        className="flex-grow p-3 rounded-xl border border-gray-300"
                        value={filling}
                        onChange={e => {
                          const newFillings = [...settings.customCakeOptions!.fillings];
                          newFillings[idx] = e.target.value;
                          setSettings({...settings, customCakeOptions: {...settings.customCakeOptions!, fillings: newFillings}});
                        }}
                        placeholder="Ex: Brigadeiro"
                      />
                      <button 
                        onClick={() => {
                          const newFillings = settings.customCakeOptions!.fillings.filter((_, i) => i !== idx);
                          setSettings({...settings, customCakeOptions: {...settings.customCakeOptions!, fillings: newFillings}});
                        }}
                        className="p-3 rounded-xl bg-red-50 text-red-600"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Frostings */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold uppercase opacity-60">Coberturas</h3>
                  <button 
                    onClick={() => setSettings({
                      ...settings, 
                      customCakeOptions: {
                        ...settings.customCakeOptions!,
                        frostings: [...settings.customCakeOptions!.frostings, '']
                      }
                    })}
                    className="p-2 rounded-lg bg-blue-50 text-blue-600"
                  >
                    <Plus size={18} />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {settings.customCakeOptions?.frostings.map((frosting, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input 
                        type="text"
                        className="flex-grow p-3 rounded-xl border border-gray-300"
                        value={frosting}
                        onChange={e => {
                          const newFrostings = [...settings.customCakeOptions!.frostings];
                          newFrostings[idx] = e.target.value;
                          setSettings({...settings, customCakeOptions: {...settings.customCakeOptions!, frostings: newFrostings}});
                        }}
                        placeholder="Ex: Chantilly"
                      />
                      <button 
                        onClick={() => {
                          const newFrostings = settings.customCakeOptions!.frostings.filter((_, i) => i !== idx);
                          setSettings({...settings, customCakeOptions: {...settings.customCakeOptions!, frostings: newFrostings}});
                        }}
                        className="p-3 rounded-xl bg-red-50 text-red-600"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Topos */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold uppercase text-black">Topo do Bolo</h3>
                  <button 
                    onClick={() => setSettings({
                      ...settings, 
                      customCakeOptions: {
                        ...settings.customCakeOptions!,
                        topos: [...(settings.customCakeOptions!.topos || []), '']
                      }
                    })}
                    className="p-2 rounded-lg bg-blue-50 text-blue-600"
                  >
                    <Plus size={18} />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(settings.customCakeOptions?.topos || []).map((topo, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input 
                        type="text"
                        className="flex-grow p-3 rounded-xl border border-gray-300"
                        value={topo}
                        onChange={e => {
                          const newTopos = [...settings.customCakeOptions!.topos];
                          newTopos[idx] = e.target.value;
                          setSettings({...settings, customCakeOptions: {...settings.customCakeOptions!, topos: newTopos}});
                        }}
                        placeholder="Ex: Parabéns"
                      />
                      <button 
                        onClick={() => {
                          const newTopos = settings.customCakeOptions!.topos.filter((_, i) => i !== idx);
                          setSettings({...settings, customCakeOptions: {...settings.customCakeOptions!, topos: newTopos}});
                        }}
                        className="p-3 rounded-xl bg-red-50 text-red-600"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4">
                <button 
                  onClick={saveSettings}
                  disabled={isSaving}
                  className="flex items-center gap-2 px-8 py-3 rounded-xl text-white font-bold shadow-lg disabled:opacity-50"
                  style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
                >
                  {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />}
                  Salvar Opções de Bolos
                </button>
                <AnimatePresence>
                  {saveSuccess && (
                    <motion.span 
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      className="text-green-600 font-bold flex items-center gap-1"
                    >
                      <CheckCircle2 size={16} /> Salvo com sucesso!
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'gallery' && (
          <div className="max-w-4xl space-y-8">
            <div className="flex items-center justify-between">
              <h2 className="text-3xl font-serif font-bold">Galeria de Imagens</h2>
              <button 
                disabled={(galleryCategories?.length || 0) >= 5}
                onClick={() => setGalleryCategories([
                  ...(galleryCategories || []),
                  { id: Date.now().toString(), name: 'Nova Categoria', images: [] }
                ])}
                className="flex items-center gap-2 px-6 py-2 rounded-xl text-white font-bold shadow-lg disabled:opacity-50"
                style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
              >
                <Plus size={20} /> Nova Categoria (Máx 5)
              </button>
            </div>

            <div className="space-y-8">
              {galleryCategories?.map((cat, catIdx) => (
                <div key={cat.id} className="glass p-6 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 flex-1">
                      <input 
                        type="text"
                        className="text-xl font-serif font-bold bg-transparent border-b border-gray-300 focus:border-blue-500 outline-none flex-1"
                        value={cat.name}
                        onChange={e => {
                          const newCats = [...galleryCategories];
                          newCats[catIdx].name = e.target.value;
                          setGalleryCategories(newCats);
                        }}
                      />
                      <Edit2 size={16} className="text-gray-400" />
                    </div>
                    <button 
                      onClick={() => deleteGalleryCategory(cat.id)}
                      className="p-2 rounded-lg bg-red-50 text-red-600"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-2">
                    {cat.images.map((img, imgIdx) => (
                      <div key={imgIdx} className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 group">
                        <img src={img} alt="Gallery" className="w-full h-full object-cover" />
                        <button 
                          onClick={() => {
                            const newCats = [...galleryCategories];
                            newCats[catIdx].images = newCats[catIdx].images.filter((_, i) => i !== imgIdx);
                            setGalleryCategories(newCats);
                          }}
                          className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                    {cat.images.length < 9 && (
                      <div className="aspect-square rounded-lg border-2 border-dashed border-gray-300 flex items-center justify-center">
                    <div className="flex flex-col gap-1">
                      <input 
                        type="file" 
                        id={`gallery-upload-${cat.id}`}
                        accept="image/*"
                        className="hidden"
                        onChange={e => handleFileChange(e, (b64) => {
                          const newCats = [...galleryCategories];
                          newCats[catIdx] = { ...newCats[catIdx], images: [...newCats[catIdx].images, b64] };
                          setGalleryCategories(newCats);
                        }, true)}
                      />
                      <label 
                        htmlFor={`gallery-upload-${cat.id}`}
                        className="w-full h-full flex flex-col items-center justify-center cursor-pointer hover:bg-gray-50 transition-colors text-black p-2"
                      >
                        <Plus size={20} className="text-gray-400" />
                        <span className="text-[8px] font-bold uppercase text-gray-400">Add Foto</span>
                      </label>
                    </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {(!galleryCategories || galleryCategories.length === 0) && (
                <div className="glass p-12 rounded-2xl text-center text-gray-500">
                  Nenhuma categoria de galeria cadastrada.
                </div>
              )}
              
              <div className="pt-4 flex items-center gap-4">
                <button 
                  onClick={saveGallery}
                  disabled={isSaving}
                  className="flex items-center gap-2 px-8 py-3 rounded-xl text-white font-bold shadow-lg disabled:opacity-50"
                  style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
                >
                  {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />}
                  Salvar Galeria
                </button>
                <AnimatePresence>
                  {saveSuccess && (
                    <motion.span 
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      className="text-green-600 font-bold flex items-center gap-1"
                    >
                      <CheckCircle2 size={18} /> Salvo com sucesso!
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'categories' && (
          <div className="max-w-4xl space-y-8">
            <div className="flex items-center justify-between">
              <h2 className="text-3xl font-serif font-bold">Gerenciar Categorias</h2>
              <button 
                onClick={() => {
                  setIsEditingCategory(null);
                  setNewCategory({ title: '', order: 0 });
                }}
                className="flex items-center gap-2 px-6 py-2 rounded-xl text-white font-bold shadow-lg"
                style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
              >
                <Plus size={20} /> Nova Categoria
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="glass p-6 rounded-2xl space-y-4 h-fit">
                <h3 className="text-xl font-serif font-bold">
                  {isEditingCategory ? 'Editar Categoria' : 'Adicionar Categoria'}
                </h3>
                <form onSubmit={handleAddCategory} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase opacity-60">Título da Categoria</label>
                    <input 
                      required
                      type="text" 
                      className="w-full p-3 rounded-xl border border-gray-300"
                      value={newCategory.title}
                      onChange={e => setNewCategory({ ...newCategory, title: e.target.value, order: newCategory.order })}
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button 
                      type="submit"
                      className="flex-grow py-3 rounded-xl text-white font-bold shadow-lg"
                      style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
                    >
                      {isEditingCategory ? 'Salvar Alterações' : 'Adicionar Categoria'}
                    </button>
                    {isEditingCategory && (
                      <button 
                        type="button"
                        onClick={() => setIsEditingCategory(null)}
                        className="p-3 rounded-xl bg-gray-200 text-gray-600"
                      >
                        <X size={20} />
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="space-y-4">
                {categories?.length > 0 ? (
                  categories.map((category, index) => (
                    <div key={category.id} className="glass p-4 rounded-xl flex gap-4 items-center">
                      <div className="flex-grow">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-white/50 flex items-center justify-center text-[10px] font-bold border border-white/20">
                            {index + 1}
                          </span>
                          <h4 className="font-bold">{category.title}</h4>
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <div className="flex flex-col gap-1 mr-2">
                          <button 
                            disabled={index === 0}
                            onClick={() => moveCategory(category.id, 'up')}
                            className="p-1 rounded bg-white/50 text-gray-600 disabled:opacity-30"
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button 
                            disabled={index === categories.length - 1}
                            onClick={() => moveCategory(category.id, 'down')}
                            className="p-1 rounded bg-white/50 text-gray-600 disabled:opacity-30"
                          >
                            <ArrowDown size={14} />
                          </button>
                        </div>
                        <button 
                          onClick={() => {
                            setIsEditingCategory(category);
                            setNewCategory({ title: category.title, order: category.order || 0 });
                          }}
                          className="p-2 rounded-lg bg-blue-50 text-blue-600"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button 
                          onClick={() => deleteCategory(category.id)}
                          className="p-2 rounded-lg bg-red-50 text-red-600"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="glass p-12 rounded-2xl text-center text-gray-500">
                    Nenhuma categoria cadastrada.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'menu' && (
          <div className="max-w-4xl space-y-8">
            <div className="flex items-center justify-between">
              <h2 className="text-3xl font-serif font-bold">Gerenciar Cardápio</h2>
              <button 
                onClick={() => {
                  setIsEditingProduct(null);
                  setNewProduct({ title: '', description: '', price: 0, image: '', categoryId: '' });
                  setPriceInput('');
                }}
                className="flex items-center gap-2 px-6 py-2 rounded-xl text-white font-bold shadow-lg"
                style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
              >
                <Plus size={20} /> Novo Produto
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="glass p-6 rounded-2xl space-y-4 h-fit">
                <h3 className="text-xl font-serif font-bold">
                  {isEditingProduct ? 'Editar Produto' : 'Adicionar Produto'}
                </h3>
                <form onSubmit={handleAddProduct} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase opacity-60">Título</label>
                    <input 
                      required
                      type="text" 
                      className="w-full p-3 rounded-xl border border-gray-300"
                      value={newProduct.title}
                      onChange={e => setNewProduct({...newProduct, title: e.target.value})}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase opacity-60">Categoria</label>
                    <select 
                      className="w-full p-3 rounded-xl border border-gray-300"
                      value={newProduct.categoryId}
                      onChange={e => setNewProduct({...newProduct, categoryId: e.target.value})}
                    >
                      <option value="">Sem Categoria</option>
                      {categories.map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.title}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase opacity-60">Descrição</label>
                    <textarea 
                      required
                      rows={3}
                      className="w-full p-3 rounded-xl border border-gray-300"
                      value={newProduct.description}
                      onChange={e => setNewProduct({...newProduct, description: e.target.value})}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase opacity-60">Tipo de Preço</label>
                    <select 
                      className="w-full p-3 rounded-xl border border-gray-300"
                      value={newProduct.priceType || 'fixed'}
                      onChange={e => setNewProduct({...newProduct, priceType: e.target.value as any})}
                    >
                      <option value="fixed">Preço Fixo</option>
                      <option value="starting">A partir de</option>
                      <option value="consult">Consultar Valor</option>
                    </select>
                  </div>
                  {newProduct.priceType !== 'consult' && (
                    <div className="space-y-1">
                      <label className="text-xs font-bold uppercase opacity-60">Preço ({currencySymbol})</label>
                      <input 
                        required
                        type="text" 
                        className="w-full p-3 rounded-xl border border-gray-300"
                        value={priceInput}
                        onChange={e => handlePriceChange(e.target.value)}
                        placeholder="0,00"
                      />
                    </div>
                  )}
                  <div className="flex items-center gap-2 p-2 bg-white/50 rounded-xl border border-white/20">
                    <input 
                      type="checkbox" 
                      id="isActive"
                      checked={newProduct.isActive !== false}
                      onChange={e => setNewProduct({...newProduct, isActive: e.target.checked})}
                      className="w-5 h-5 rounded border-gray-300"
                    />
                    <label htmlFor="isActive" className="text-sm font-bold text-gray-700">Produto Ativo (visível no cardápio)</label>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-white/50 rounded-xl border border-white/20">
                    <input 
                      type="checkbox" 
                      id="isCustomCake"
                      checked={newProduct.isCustomCake}
                      onChange={e => setNewProduct({...newProduct, isCustomCake: e.target.checked})}
                      className="w-5 h-5 rounded border-gray-300"
                    />
                    <label htmlFor="isCustomCake" className="text-sm font-bold text-gray-700">Este é um bolo personalizado?</label>
                  </div>
                  {newProduct.isCustomCake && (
                    <div className="space-y-1">
                      <label className="text-xs font-bold uppercase opacity-60">Categoria de Galeria</label>
                      <select 
                        className="w-full p-3 rounded-xl border border-gray-300"
                        value={newProduct.galleryCategoryId}
                        onChange={e => setNewProduct({...newProduct, galleryCategoryId: e.target.value})}
                      >
                        <option value="">Nenhuma</option>
                        {galleryCategories?.map(cat => (
                          <option key={cat.id} value={cat.id}>{cat.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase opacity-60">Imagem</label>
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-4">
                        <div className="w-20 h-20 rounded-xl bg-white/50 border border-gray-200 flex items-center justify-center overflow-hidden shadow-sm">
                          {newProduct.image ? (
                            <img src={newProduct.image} alt="Preview" className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon className="text-gray-400" />
                          )}
                        </div>
                        <div className="flex flex-col gap-1">
                          <input 
                            type="file" 
                            id="product-image-upload"
                            accept="image/*"
                            onChange={e => handleFileChange(e, (b64) => setNewProduct({...newProduct, image: b64}))}
                            className="hidden"
                          />
                          <label 
                            htmlFor="product-image-upload"
                            className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs font-bold cursor-pointer hover:bg-gray-50 transition-colors text-black"
                          >
                            Selecionar Imagem
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button 
                      type="submit"
                      className="flex-grow py-3 rounded-xl text-white font-bold shadow-lg"
                      style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
                    >
                      {isEditingProduct ? 'Salvar Alterações' : 'Adicionar ao Cardápio'}
                    </button>
                    {isEditingProduct && (
                      <button 
                        type="button"
                        onClick={() => setIsEditingProduct(null)}
                        className="p-3 rounded-xl bg-gray-200 text-gray-600"
                      >
                        <X size={20} />
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="space-y-4">
                {loading ? (
                  <div className="flex flex-col items-center justify-center p-12 text-gray-500 gap-2">
                    <Loader2 className="animate-spin" />
                    <span>Carregando cardápio...</span>
                  </div>
                ) : products?.length > 0 ? (
                  products.map(product => (
                    <div key={product.id} className="glass p-4 rounded-xl flex gap-4 items-center">
                      <img src={product?.image} alt={product?.title} className="w-16 h-16 rounded-lg object-cover" />
                      <div className="flex-grow">
                        <h4 className="font-bold">{product?.title}</h4>
                        <p className="text-xs text-gray-500 mb-1">
                          {categories.find(c => c.id === product.categoryId)?.title || 'Sem Categoria'}
                        </p>
                        <p className="text-sm font-bold" style={{ color: settings?.primaryColor }}>
                          {product?.priceType === 'consult' ? (
                            'Consultar Valor'
                          ) : (
                            `${product?.priceType === 'starting' ? 'A partir de ' : ''}${currencySymbol} ${product?.price?.toFixed(2).replace('.', ',')}`
                          )}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => toggleProductStatus(product)}
                          className={cn(
                            "p-2 rounded-lg transition-colors",
                            product.isActive === false ? "bg-gray-100 text-gray-400" : "bg-green-50 text-green-600"
                          )}
                          title={product.isActive === false ? "Ativar Produto" : "Inativar Produto"}
                        >
                          {product.isActive === false ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                        <button 
                          onClick={() => {
                            setIsEditingProduct(product);
                            setNewProduct({
                              title: product.title,
                              description: product.description,
                              price: product.price,
                              image: product.image,
                              categoryId: product.categoryId || '',
                              isCustomCake: product.isCustomCake || false,
                              galleryCategoryId: product.galleryCategoryId || '',
                              isActive: product.isActive !== false
                            });
                            setPriceInput(product.price.toFixed(2).replace('.', ','));
                          }}
                          className="p-2 rounded-lg bg-blue-50 text-blue-600"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button 
                          onClick={() => deleteProduct(product.id)}
                          className="p-2 rounded-lg bg-red-50 text-red-600"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="glass p-12 rounded-2xl text-center text-gray-500">
                    Nenhum produto cadastrado.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="max-w-5xl space-y-8">
            <div className="flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h2 className="text-3xl font-serif font-bold">Histórico de Pedidos</h2>
                <div className="flex flex-wrap gap-2">
                  <button 
                    onClick={() => setShowBirthdaysOnly(!showBirthdaysOnly)}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all",
                      showBirthdaysOnly ? "text-white shadow-md" : "bg-white/50 text-gray-600 border border-gray-200"
                    )}
                    style={showBirthdaysOnly ? { backgroundColor: settings?.primaryColor || '#865d39' } : {}}
                  >
                    <Cake size={18} /> Aniversariantes da Semana
                  </button>
                  <button 
                    onClick={() => {
                      const printWindow = window.open('', '_blank');
                      if (!printWindow) return;
                      
                      let content = filteredOrders.map(order => {
                        const dateStr = order.createdAt?.toDate ? order.createdAt.toDate().toLocaleString('pt-BR') : 'N/A';
                        let itemsHtml = order.items.map(item => `
                          <div style="display: flex; justify-content: space-between; border-bottom: 1px dashed #ccc; padding: 4px 0;">
                            <span>${item.quantity}x ${item.title}</span>
                            <span>R$ ${(item.price * item.quantity).toFixed(2).replace('.', ',')}</span>
                          </div>
                        `).join('');

                        return `
                          <div style="page-break-after: always; padding: 10mm; border: 1px solid #000; margin-bottom: 20px;">
                            <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 10px;">
                              <h2 style="margin: 0;">${settings.brandName}</h2>
                              <p style="margin: 5px 0; font-size: 10px;">${dateStr}</p>
                            </div>
                            <div style="margin-bottom: 10px;"><span style="font-weight: bold;">CLIENTE:</span> ${order.customerName}</div>
                            <div style="margin-bottom: 10px;"><span style="font-weight: bold;">TELEFONE:</span> ${order.phone}</div>
                            <div style="margin-bottom: 10px;"><span style="font-weight: bold;">ENDEREÇO:</span> ${order.address}</div>
                            <div style="margin-bottom: 10px;"><span style="font-weight: bold;">ITENS:</span><div style="margin-top: 5px;">${itemsHtml}</div></div>
                            <div style="text-align: right; font-weight: bold; font-size: 16px; border-top: 2px solid #000; padding-top: 10px; margin-top: 10px;">
                              TOTAL: R$ ${order.total.toFixed(2).replace('.', ',')}
                            </div>
                          </div>
                        `;
                      }).join('');

                      printWindow.document.write(`
                        <html>
                          <head><title>Comandas</title><style>body { font-family: 'Courier New', Courier, monospace; }</style></head>
                          <body>
                            ${content}
                            <script>window.onload = () => { window.print(); window.onafterprint = () => window.close(); };</script>
                          </body>
                        </html>
                      `);
                      printWindow.document.close();
                    }}
                    disabled={filteredOrders.length === 0}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/50 text-gray-600 border border-gray-200 font-bold hover:bg-white/80 transition-all disabled:opacity-50"
                  >
                    <Printer size={18} /> Imprimir por Período
                  </button>
                </div>
              </div>

              <div className="glass p-6 rounded-2xl grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase opacity-60">Buscar por Nome</label>
                  <div className="relative">
                    <input 
                      type="text" 
                      placeholder="Nome do cliente..." 
                      className="w-full p-3 pl-10 rounded-xl border border-gray-300 focus:ring-2 outline-none"
                      style={{ '--tw-ring-color': settings?.primaryColor || '#865d39' } as any}
                      value={orderSearch}
                      onChange={e => setOrderSearch(e.target.value)}
                    />
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                      <Package size={18} />
                    </div>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase opacity-60">Data Inicial</label>
                  <div className="relative">
                    <input 
                      type="date" 
                      className="w-full p-3 pl-10 rounded-xl border border-gray-300 focus:ring-2 outline-none"
                      style={{ '--tw-ring-color': settings?.primaryColor || '#865d39' } as any}
                      value={startDate}
                      onChange={e => setStartDate(e.target.value)}
                    />
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                      <Calendar size={18} />
                    </div>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase opacity-60">Data Final</label>
                  <div className="relative">
                    <input 
                      type="date" 
                      className="w-full p-3 pl-10 rounded-xl border border-gray-300 focus:ring-2 outline-none"
                      style={{ '--tw-ring-color': settings?.primaryColor || '#865d39' } as any}
                      value={endDate}
                      onChange={e => setEndDate(e.target.value)}
                    />
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                      <Calendar size={18} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-1 gap-6">
              {loading ? (
                <div className="flex flex-col items-center justify-center p-12 text-gray-500 gap-2">
                  <Loader2 className="animate-spin" />
                  <span>Carregando pedidos...</span>
                </div>
              ) : filteredOrders?.length > 0 ? (
                filteredOrders.map(order => (
                  <div key={order.id} className="glass p-6 rounded-2xl shadow-sm space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/20 pb-4">
                      <div>
                        <h3 className="text-xl font-bold">{order?.customerName}</h3>
                        <p className="text-sm text-gray-500">
                          {order?.createdAt?.toDate ? order.createdAt.toDate().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'Data indisponível'}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="text-xs font-bold uppercase text-gray-400">Total</p>
                          <p className="text-xl font-bold" style={{ color: settings?.primaryColor || '#865d39' }}>
                            R$ {order?.total?.toFixed(2).replace('.', ',')}
                          </p>
                        </div>
                        <div className="flex gap-2 ml-4">
                          <button 
                            onClick={() => printOrder(order)}
                            className="p-2 rounded-lg bg-gray-50 text-gray-600 hover:bg-gray-100 transition-colors"
                            title="Imprimir Comanda"
                          >
                            <Printer size={18} />
                          </button>
                          <button 
                            onClick={() => {
                              setIsEditingOrder(order);
                              setEditOrderForm({
                                customerName: order.customerName,
                                phone: order.phone,
                                address: order.address,
                                birthday: order.birthday,
                                email: order.email,
                                observation: order.observation,
                                pickupDate: order.pickupDate || ''
                              });
                            }}
                            className="p-2 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                          >
                            <Edit2 size={18} />
                          </button>
                          <button 
                            onClick={() => deleteOrder(order.id)}
                            className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <p className="text-sm flex items-center gap-2">
                          <strong>Telefone:</strong> {order?.phone}
                          <a 
                            href={`https://wa.me/${order?.phone?.replace(/\D/g, '')}`} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-green-600 hover:text-green-700 transition-colors"
                            title="Conversar no WhatsApp"
                          >
                            <MessageCircle size={18} />
                          </a>
                        </p>
                        <p className="text-sm"><strong>Endereço:</strong> {order?.address}</p>
                        <p className="text-sm"><strong>Aniversário:</strong> {order?.birthday}</p>
                        <p className="text-sm"><strong>E-mail:</strong> {order?.email}</p>
                        {order?.observation && <p className="text-sm italic text-gray-600">"{order.observation}"</p>}
                      </div>
                      <div className="bg-white/30 p-4 rounded-xl">
                        <h4 className="text-xs font-bold uppercase text-gray-500 mb-2">Itens do Pedido</h4>
                        <ul className="space-y-1">
                          {order?.items?.map((item: any, idx: number) => (
                            <li key={idx} className="text-sm flex justify-between">
                              <span>{item?.quantity}x {item?.title}</span>
                              <span className="font-mono">R$ {(item?.price * item?.quantity)?.toFixed(2).replace('.', ',')}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="glass p-12 rounded-2xl text-center text-gray-500">
                  Nenhum pedido encontrado.
                </div>
              )}
            </div>
          </div>
        )}
      </main>
      <AnimatePresence>
        {confirmModal.isOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl p-8 text-center space-y-6"
            >
              <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto">
                <Trash2 size={32} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-serif font-bold text-gray-800">{confirmModal.title}</h3>
                <p className="text-gray-500 text-sm">{confirmModal.message}</p>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                  className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-600 font-bold"
                >
                  Cancelar
                </button>
                <button 
                  onClick={confirmModal.onConfirm}
                  className="flex-1 py-3 rounded-xl text-white font-bold shadow-lg"
                  style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
                >
                  Sim, Excluir
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isEditingOrder && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsEditingOrder(null)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-2xl font-serif font-bold">Editar Pedido</h2>
                <button onClick={() => setIsEditingOrder(null)} className="p-2 hover:bg-gray-100 rounded-full">
                  <X size={24} />
                </button>
              </div>
              <form onSubmit={handleEditOrder} className="p-6 overflow-y-auto space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-gray-500">Nome do Cliente</label>
                  <input 
                    required
                    type="text" 
                    className="w-full p-3 rounded-xl border border-gray-300"
                    value={editOrderForm.customerName || ''}
                    onChange={e => setEditOrderForm({...editOrderForm, customerName: e.target.value})}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase text-gray-500">Telefone</label>
                    <input 
                      required
                      type="text" 
                      className="w-full p-3 rounded-xl border border-gray-300"
                      value={editOrderForm.phone || ''}
                      onChange={e => {
                        let val = e.target.value.replace(/\D/g, '');
                        if (settings.whatsappCountryCode === '+55') {
                          if (val.length > 11) val = val.slice(0, 11);
                          if (val.length > 7) val = `(${val.slice(0, 2)}) ${val.slice(2, 7)}-${val.slice(7)}`;
                          else if (val.length > 2) val = `(${val.slice(0, 2)}) ${val.slice(2)}`;
                        } else if (settings.whatsappCountryCode === '+1') {
                          if (val.length > 10) val = val.slice(0, 10);
                          if (val.length > 6) val = `(${val.slice(0, 3)}) ${val.slice(3, 6)}-${val.slice(6)}`;
                          else if (val.length > 3) val = `(${val.slice(0, 3)}) ${val.slice(3)}`;
                        }
                        setEditOrderForm({...editOrderForm, phone: val});
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase text-gray-500">Aniversário</label>
                    <input 
                      type="text" 
                      className="w-full p-3 rounded-xl border border-gray-300"
                      value={editOrderForm.birthday || ''}
                      onChange={e => setEditOrderForm({...editOrderForm, birthday: e.target.value})}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-gray-500">E-mail</label>
                  <input 
                    type="email" 
                    className="w-full p-3 rounded-xl border border-gray-300"
                    value={editOrderForm.email || ''}
                    onChange={e => setEditOrderForm({...editOrderForm, email: e.target.value})}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-gray-500">Endereço</label>
                  <textarea 
                    rows={2}
                    className="w-full p-3 rounded-xl border border-gray-300"
                    value={editOrderForm.address || ''}
                    onChange={e => setEditOrderForm({...editOrderForm, address: e.target.value})}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-black">Data de Entrega/Retirada</label>
                  <input 
                    type="text" 
                    className="w-full p-3 rounded-xl border border-gray-300"
                    placeholder="DD/MM/AAAA"
                    value={editOrderForm.pickupDate || ''}
                    onChange={e => {
                      let val = e.target.value.replace(/\D/g, '');
                      if (val.length > 8) val = val.slice(0, 8);
                      if (val.length > 4) val = val.slice(0, 2) + '/' + val.slice(2, 4) + '/' + val.slice(4);
                      else if (val.length > 2) val = val.slice(0, 2) + '/' + val.slice(2);
                      setEditOrderForm({...editOrderForm, pickupDate: val});
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-black">Observação</label>
                  <textarea 
                    rows={2}
                    className="w-full p-3 rounded-xl border border-gray-300"
                    value={editOrderForm.observation || ''}
                    onChange={e => setEditOrderForm({...editOrderForm, observation: e.target.value})}
                  />
                </div>
                <div className="flex gap-3 pt-4">
                  <button 
                    type="button"
                    onClick={() => setIsEditingOrder(null)}
                    className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-600 font-bold"
                  >
                    Cancelar
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-3 rounded-xl text-white font-bold shadow-lg"
                    style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
                  >
                    Salvar Alterações
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
