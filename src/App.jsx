import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useAuth } from './context/AuthContext'
import AuthPage from './pages/AuthPage'
import {
  Home, Utensils, Dumbbell, Camera, CalendarDays, Settings,
  Plus, Minus, Search, X, ChevronLeft, ChevronRight, Trash2,
  TrendingUp, Flame, Target, Award, Edit3, Save, Download,
  ArrowUpRight, ArrowDownRight, Clock, Star, BarChart3,
  CheckCircle2, Circle, Image as ImageIcon, SlidersHorizontal,
  Weight, Beef, Wheat, Droplets, Leaf, Moon, Sun, Coffee,
  ChevronDown, ChevronUp, Info, Zap, RotateCcw, FileJson,
  BookOpen, AlertTriangle, CheckCircle, Play
} from 'lucide-react'

// ─── HELPERS ──────────────────────────────────────────────
const pad2 = n => String(n).padStart(2, '0')
const toDateStr = (d) => `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`
const today = () => toDateStr(new Date())
const fmt = (d) => new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const fmtFull = (d) => new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000)

// API-backed state hook: fetches on mount, saves on every change
function useApiState(token, key, defaultVal) {
  const [val, setValRaw] = useState(defaultVal)
  useEffect(() => {
    if (!token) return
    fetch('/api/' + key, { headers: { Authorization: 'Bearer ' + token } })
      .then(r => r.json())
      .then(r => { if (r?.data != null) setValRaw(r.data) })
      .catch(() => {})
  }, [token, key])
  const setVal = useCallback((newValOrFn) => {
    setValRaw(prev => {
      const next = typeof newValOrFn === 'function' ? newValOrFn(prev) : newValOrFn
      if (token) {
        fetch('/api/' + key, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ data: next }),
        }).catch(console.error)
      }
      return next
    })
  }, [token, key])
  return [val, setVal]
}

// Normalize accented characters + ligatures for search
const normalize = (s) => s.replace(/œ/gi, 'oe').replace(/æ/gi, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Fuzzy search: matches if all search words appear (in any order) as substrings in the target
// Each word can be partial (e.g. "poul" matches "poulet", "blan poule" matches "Blanc de poulet")
function fuzzyMatch(target, query) {
  const t = normalize(target)
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return { match: false, score: 0 }
  for (const w of words) {
    if (!t.includes(w)) return { match: false, score: 0 }
  }
  // Score: prioritize exact start match, then shorter names (more relevant)
  let score = 100
  if (t.startsWith(words[0])) score += 50
  if (t === normalize(query)) score += 100
  score -= target.length
  return { match: true, score }
}

function fuzzySearch(items, query, key = 'name', limit = 15) {
  if (!query.trim()) return []
  return items
    .map(item => ({ item, ...fuzzyMatch(typeof key === 'function' ? key(item) : item[key], query) }))
    .filter(r => r.match)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(r => r.item)
}

// ─── FOOD DATABASE (~100 aliments) ──────────────────────
const FOODS = [
  // Protéines animales
  { name:"Blanc de poulet", cal:165, p:31, g:0, l:3.6, f:0, avantages:"Riche en protéines maigres, idéal post-training", moment:"Déjeuner/Dîner", cat:"Protéines" },
  { name:"Escalope de dinde", cal:135, p:30, g:0, l:1.5, f:0, avantages:"Très maigre, haute teneur en protéines", moment:"Déjeuner/Dîner", cat:"Protéines" },
  { name:"Steak haché 5%", cal:137, p:26, g:0, l:5, f:0, avantages:"Riche en fer et protéines", moment:"Déjeuner/Dîner", cat:"Protéines" },
  { name:"Steak haché 15%", cal:217, p:24, g:0, l:15, f:0, avantages:"Plus calorique, bon en prise de masse", moment:"Déjeuner/Dîner", cat:"Protéines" },
  { name:"Saumon", cal:208, p:20, g:0, l:13, f:0, avantages:"Oméga-3, anti-inflammatoire", moment:"Déjeuner/Dîner", cat:"Protéines" },
  { name:"Thon en boîte (naturel)", cal:116, p:26, g:0, l:1, f:0, avantages:"Pratique, riche en protéines", moment:"Collation/Déjeuner", cat:"Protéines" },
  { name:"Crevettes", cal:99, p:24, g:0.2, l:0.3, f:0, avantages:"Faible en gras, riche en protéines", moment:"Déjeuner/Dîner", cat:"Protéines" },
  { name:"Œuf entier (100g)", cal:155, p:13, g:1.1, l:11, f:0, avantages:"Protéine complète, vitamines B", moment:"Petit-déjeuner/Collation", cat:"Protéines" },
  { name:"Œuf (1 unité ~60g)", cal:133, p:10, g:1, l:9, f:0, unit:{name:"œuf", grams:60}, avantages:"Protéine complète, ~80 kcal par œuf, pratique", moment:"Petit-déjeuner/Collation", cat:"Protéines" },
  { name:"Blanc d'œuf", cal:52, p:11, g:0.7, l:0.2, f:0, avantages:"Protéine pure, zéro gras", moment:"Petit-déjeuner", cat:"Protéines" },
  { name:"Fromage blanc 0%", cal:46, p:8, g:3.5, l:0.1, f:0, avantages:"Caséine, idéal avant le coucher", moment:"Collation/Soir", cat:"Protéines" },
  { name:"Skyr", cal:63, p:11, g:4, l:0.2, f:0, avantages:"Ultra-protéiné, texture épaisse", moment:"Petit-déjeuner/Collation", cat:"Protéines" },
  { name:"Yaourt grec", cal:97, p:9, g:3.6, l:5, f:0, avantages:"Probiotiques, protéines", moment:"Petit-déjeuner/Collation", cat:"Protéines" },
  { name:"Cottage cheese", cal:98, p:11, g:3.4, l:4.3, f:0, avantages:"Caséine lente, idéal soir", moment:"Collation/Soir", cat:"Protéines" },
  { name:"Whey protéine", cal:380, p:78, g:6, l:5, f:0, avantages:"Absorption rapide, post-training idéal", moment:"Post-entraînement", cat:"Suppléments" },
  { name:"Caséine", cal:360, p:75, g:5, l:3, f:0, avantages:"Absorption lente, anti-catabolique", moment:"Soir", cat:"Suppléments" },

  // Féculents & Glucides
  { name:"Riz blanc (cuit)", cal:130, p:2.7, g:28, l:0.3, f:0.4, avantages:"Énergie rapide, digestion facile", moment:"Déjeuner/Dîner", cat:"Féculents" },
  { name:"Riz complet (cuit)", cal:123, p:2.7, g:26, l:0.9, f:1.8, avantages:"IG bas, fibres, énergie durable", moment:"Déjeuner/Dîner", cat:"Féculents" },
  { name:"Riz basmati (cuit)", cal:121, p:3.5, g:25, l:0.4, f:0.4, avantages:"IG modéré, léger", moment:"Déjeuner/Dîner", cat:"Féculents" },
  { name:"Pâtes (cuites)", cal:131, p:5, g:25, l:1.1, f:1.8, avantages:"Énergie durable", moment:"Déjeuner/Dîner", cat:"Féculents" },
  { name:"Pâtes complètes (cuites)", cal:124, p:5.3, g:25, l:0.5, f:3.9, avantages:"Plus de fibres, IG bas", moment:"Déjeuner/Dîner", cat:"Féculents" },
  { name:"Patate douce (cuite)", cal:86, p:1.6, g:20, l:0.1, f:3, avantages:"IG bas, vitamines A, énergie stable", moment:"Déjeuner/Dîner", cat:"Féculents" },
  { name:"Pomme de terre (cuite)", cal:77, p:2, g:17, l:0.1, f:2.2, avantages:"Rassasiante, potassium", moment:"Déjeuner/Dîner", cat:"Féculents" },
  { name:"Pain complet", cal:247, p:13, g:41, l:3.4, f:7, avantages:"Fibres, énergie longue durée", moment:"Petit-déjeuner/Déjeuner", cat:"Féculents" },
  { name:"Pain blanc", cal:265, p:9, g:49, l:3.2, f:2.7, avantages:"Énergie rapide post-training", moment:"Post-entraînement", cat:"Féculents" },
  { name:"Flocons d'avoine", cal:389, p:17, g:66, l:7, f:11, avantages:"Énergie stable, fibres, parfait au petit-déj", moment:"Petit-déjeuner", cat:"Féculents" },
  { name:"Quinoa (cuit)", cal:120, p:4.4, g:21, l:1.9, f:2.8, avantages:"Protéine végétale complète", moment:"Déjeuner/Dîner", cat:"Féculents" },
  { name:"Boulgour (cuit)", cal:83, p:3.1, g:19, l:0.2, f:4.5, avantages:"Fibres, IG modéré", moment:"Déjeuner/Dîner", cat:"Féculents" },
  { name:"Semoule (cuite)", cal:112, p:3.6, g:23, l:0.2, f:1.4, avantages:"Énergie rapide", moment:"Déjeuner/Dîner", cat:"Féculents" },
  { name:"Lentilles (cuites)", cal:116, p:9, g:20, l:0.4, f:8, avantages:"Protéines végétales, fer, fibres", moment:"Déjeuner/Dîner", cat:"Légumineuses" },
  { name:"Pois chiches (cuits)", cal:164, p:9, g:27, l:2.6, f:8, avantages:"Protéines, fibres, rassasiants", moment:"Déjeuner/Dîner", cat:"Légumineuses" },
  { name:"Haricots rouges (cuits)", cal:127, p:8.7, g:23, l:0.5, f:6.4, avantages:"Protéines végétales, fibres", moment:"Déjeuner/Dîner", cat:"Légumineuses" },

  // Fruits
  { name:"Banane", cal:89, p:1.1, g:23, l:0.3, f:2.6, avantages:"Énergie rapide, potassium, pré/post-training", moment:"Pré/Post-entraînement", cat:"Fruits" },
  { name:"Pomme", cal:52, p:0.3, g:14, l:0.2, f:2.4, avantages:"Fibres, coupe-faim naturel", moment:"Collation", cat:"Fruits" },
  { name:"Myrtilles", cal:57, p:0.7, g:14, l:0.3, f:2.4, avantages:"Antioxydants puissants", moment:"Petit-déjeuner/Collation", cat:"Fruits" },
  { name:"Fraises", cal:32, p:0.7, g:8, l:0.3, f:2, avantages:"Vitamine C, faible en calories", moment:"Collation", cat:"Fruits" },
  { name:"Orange", cal:47, p:0.9, g:12, l:0.1, f:2.4, avantages:"Vitamine C, hydratation", moment:"Collation", cat:"Fruits" },
  { name:"Kiwi", cal:61, p:1.1, g:15, l:0.5, f:3, avantages:"Vitamine C, digestion", moment:"Petit-déjeuner", cat:"Fruits" },
  { name:"Mangue", cal:60, p:0.8, g:15, l:0.4, f:1.6, avantages:"Vitamines A et C", moment:"Collation", cat:"Fruits" },
  { name:"Ananas", cal:50, p:0.5, g:13, l:0.1, f:1.4, avantages:"Bromélaïne, anti-inflammatoire", moment:"Collation", cat:"Fruits" },
  { name:"Dattes (séchées)", cal:277, p:1.8, g:75, l:0.2, f:7, avantages:"Énergie concentrée, pré-training", moment:"Pré-entraînement", cat:"Fruits" },
  { name:"Raisin sec", cal:299, p:3.1, g:79, l:0.5, f:3.7, avantages:"Énergie rapide, fer", moment:"Collation", cat:"Fruits" },

  // Légumes
  { name:"Brocoli", cal:34, p:2.8, g:7, l:0.4, f:2.6, avantages:"Vitamines, fibres, anti-cancer", moment:"Déjeuner/Dîner", cat:"Légumes" },
  { name:"Épinards", cal:23, p:2.9, g:3.6, l:0.4, f:2.2, avantages:"Fer, vitamines, nitrates", moment:"Déjeuner/Dîner", cat:"Légumes" },
  { name:"Haricots verts", cal:31, p:1.8, g:7, l:0.1, f:3.4, avantages:"Fibres, faible en calories", moment:"Déjeuner/Dîner", cat:"Légumes" },
  { name:"Courgette", cal:17, p:1.2, g:3.1, l:0.3, f:1, avantages:"Très faible en calories", moment:"Déjeuner/Dîner", cat:"Légumes" },
  { name:"Tomate", cal:18, p:0.9, g:3.9, l:0.2, f:1.2, avantages:"Lycopène, antioxydant", moment:"Déjeuner/Dîner", cat:"Légumes" },
  { name:"Concombre", cal:15, p:0.7, g:3.6, l:0.1, f:0.5, avantages:"Hydratation, très peu calorique", moment:"Collation/Repas", cat:"Légumes" },
  { name:"Carotte", cal:41, p:0.9, g:10, l:0.2, f:2.8, avantages:"Vitamine A, bêta-carotène", moment:"Collation/Repas", cat:"Légumes" },
  { name:"Poivron", cal:20, p:0.9, g:4.6, l:0.2, f:1.7, avantages:"Vitamine C, antioxydants", moment:"Déjeuner/Dîner", cat:"Légumes" },
  { name:"Avocat", cal:160, p:2, g:9, l:15, f:7, avantages:"Bons lipides, oméga-9, rassasiant", moment:"Petit-déjeuner/Déjeuner", cat:"Légumes" },
  { name:"Champignons", cal:22, p:3.1, g:3.3, l:0.3, f:1, avantages:"Vitamine D, faible en calories", moment:"Déjeuner/Dîner", cat:"Légumes" },
  { name:"Salade verte", cal:15, p:1.4, g:2.9, l:0.2, f:1.3, avantages:"Fibres, volume, très peu calorique", moment:"Déjeuner/Dîner", cat:"Légumes" },

  // Lipides & Oléagineux
  { name:"Amandes", cal:579, p:21, g:22, l:49, f:13, avantages:"Bons lipides, vitamine E, magnésium", moment:"Collation", cat:"Oléagineux" },
  { name:"Noix", cal:654, p:15, g:14, l:65, f:7, avantages:"Oméga-3, santé cérébrale", moment:"Collation", cat:"Oléagineux" },
  { name:"Noix de cajou", cal:553, p:18, g:30, l:44, f:3.3, avantages:"Magnésium, zinc", moment:"Collation", cat:"Oléagineux" },
  { name:"Beurre de cacahuète", cal:588, p:25, g:20, l:50, f:6, avantages:"Dense en énergie, protéines, prise de masse", moment:"Petit-déjeuner/Collation", cat:"Oléagineux" },
  { name:"Huile d'olive", cal:884, p:0, g:0, l:100, f:0, avantages:"Oméga-9, anti-inflammatoire", moment:"Cuisson/Assaisonnement", cat:"Huiles" },
  { name:"Huile de coco", cal:862, p:0, g:0, l:100, f:0, avantages:"TCM, énergie rapide", moment:"Cuisson", cat:"Huiles" },
  { name:"Graines de chia", cal:486, p:17, g:42, l:31, f:34, avantages:"Oméga-3, fibres exceptionnelles", moment:"Petit-déjeuner", cat:"Graines" },
  { name:"Graines de lin", cal:534, p:18, g:29, l:42, f:27, avantages:"Oméga-3 végétaux, lignanes", moment:"Petit-déjeuner", cat:"Graines" },
  { name:"Graines de tournesol", cal:584, p:21, g:20, l:51, f:9, avantages:"Vitamine E, magnésium", moment:"Collation", cat:"Graines" },

  // Produits laitiers
  { name:"Lait demi-écrémé", cal:46, p:3.2, g:4.8, l:1.6, f:0, avantages:"Calcium, protéines", moment:"Petit-déjeuner", cat:"Produits laitiers" },
  { name:"Lait entier", cal:61, p:3.2, g:4.8, l:3.3, f:0, avantages:"Plus calorique, vitamines liposolubles", moment:"Petit-déjeuner/Collation", cat:"Produits laitiers" },
  { name:"Lait d'amande (non sucré)", cal:15, p:0.6, g:0.3, l:1.1, f:0.2, avantages:"Alternative végétale, faible en calories", moment:"Petit-déjeuner", cat:"Produits laitiers" },
  { name:"Mozzarella", cal:280, p:28, g:3.1, l:17, f:0, avantages:"Riche en protéines, calcium", moment:"Repas", cat:"Produits laitiers" },
  { name:"Parmesan", cal:431, p:38, g:4.1, l:29, f:0, avantages:"Très riche en protéines et calcium", moment:"Assaisonnement", cat:"Produits laitiers" },
  { name:"Beurre", cal:717, p:0.9, g:0.1, l:81, f:0, avantages:"Vitamines liposolubles", moment:"Cuisson", cat:"Produits laitiers" },

  // Autres
  { name:"Miel", cal:304, p:0.3, g:82, l:0, f:0.2, avantages:"Énergie rapide naturelle", moment:"Pré-entraînement/Petit-déj", cat:"Sucres" },
  { name:"Chocolat noir 70%", cal:598, p:8, g:33, l:43, f:11, avantages:"Antioxydants, magnésium, plaisir", moment:"Collation", cat:"Sucres" },
  { name:"Confiture", cal:250, p:0.6, g:63, l:0.1, f:1, avantages:"Énergie rapide", moment:"Petit-déjeuner", cat:"Sucres" },
  { name:"Galettes de riz", cal:387, p:8, g:81, l:3.5, f:4.2, avantages:"Collation légère, pré-training", moment:"Collation", cat:"Féculents" },
  { name:"Houmous", cal:166, p:8, g:14, l:10, f:6, avantages:"Protéines végétales, bons lipides", moment:"Collation", cat:"Légumineuses" },
  { name:"Tofu", cal:76, p:8, g:1.9, l:4.8, f:0.3, avantages:"Protéine végétale complète", moment:"Déjeuner/Dîner", cat:"Protéines" },
  { name:"Tempeh", cal:192, p:20, g:8, l:11, f:0, avantages:"Probiotiques, protéines fermentées", moment:"Déjeuner/Dîner", cat:"Protéines" },
  { name:"Soja (edamame)", cal:121, p:12, g:9, l:5, f:5, avantages:"Protéines complètes végétales", moment:"Collation/Repas", cat:"Légumineuses" },
  { name:"Crème de riz", cal:370, p:6, g:83, l:1, f:2, avantages:"Énergie rapide, facile à digérer", moment:"Pré/Post-entraînement", cat:"Suppléments" },
  { name:"Maltodextrine", cal:380, p:0, g:95, l:0, f:0, avantages:"IG très haut, recharge glycogène", moment:"Post-entraînement", cat:"Suppléments" },
  { name:"Créatine", cal:0, p:0, g:0, l:0, f:0, avantages:"Force, volume musculaire, récupération", moment:"Quotidien", cat:"Suppléments" },
  { name:"BCAA", cal:0, p:0, g:0, l:0, f:0, avantages:"Récupération, anti-catabolique", moment:"Intra-entraînement", cat:"Suppléments" },

  // Plats courants
  { name:"Wrap poulet-crudités", cal:220, p:18, g:22, l:6, f:2, avantages:"Équilibré, pratique", moment:"Déjeuner", cat:"Plats" },
  { name:"Bowl riz-saumon-avocat", cal:450, p:28, g:45, l:16, f:5, avantages:"Complet, macros équilibrés", moment:"Déjeuner/Dîner", cat:"Plats" },
  { name:"Overnight oats", cal:300, p:12, g:45, l:8, f:6, avantages:"Pratique, énergie stable", moment:"Petit-déjeuner", cat:"Plats" },
  { name:"Smoothie protéiné", cal:280, p:30, g:35, l:4, f:3, avantages:"Rapide, complet post-training", moment:"Post-entraînement", cat:"Plats" },
  { name:"Salade César", cal:180, p:14, g:8, l:11, f:2, avantages:"Légère, protéines", moment:"Déjeuner", cat:"Plats" },
  { name:"Omelette 3 œufs", cal:280, p:21, g:1, l:21, f:0, avantages:"Riche en protéines, rapide", moment:"Petit-déjeuner", cat:"Plats" },
  { name:"Porridge", cal:120, p:4, g:21, l:2.5, f:2, avantages:"Énergie longue durée, réconfortant", moment:"Petit-déjeuner", cat:"Plats" },
  { name:"Pain complet + beurre de cacahuète", cal:350, p:14, g:35, l:18, f:5, avantages:"Énergie + protéines, prise de masse", moment:"Petit-déjeuner/Collation", cat:"Plats" },

  // Boissons
  { name:"Café noir", cal:2, p:0.3, g:0, l:0, f:0, avantages:"Boost énergie, thermogénique", moment:"Matin/Pré-entraînement", cat:"Boissons" },
  { name:"Thé vert", cal:1, p:0, g:0.2, l:0, f:0, avantages:"Antioxydants, métabolisme", moment:"Matin/Après-midi", cat:"Boissons" },
  { name:"Jus d'orange (frais)", cal:45, p:0.7, g:10, l:0.2, f:0.2, avantages:"Vitamine C, énergie rapide", moment:"Petit-déjeuner", cat:"Boissons" },
  { name:"Lait de coco", cal:230, p:2.3, g:6, l:24, f:0, avantages:"TCM, onctueux", moment:"Cuisine/Smoothie", cat:"Boissons" },
]

// ─── EXERCISES DATABASE ─────────────────────────────────
const EXERCISES = [
  // Haltères/Barres - Composés
  { name:"Développé couché (barre)", type:"weight", cat:"Haltères/Barres", muscle:"Pectoraux", compound:true },
  { name:"Développé incliné (barre)", type:"weight", cat:"Haltères/Barres", muscle:"Pectoraux", compound:true },
  { name:"Développé couché haltères", type:"weight", cat:"Haltères/Barres", muscle:"Pectoraux", compound:true },
  { name:"Développé incliné haltères", type:"weight", cat:"Haltères/Barres", muscle:"Pectoraux", compound:true },
  { name:"Squat (barre)", type:"weight", cat:"Haltères/Barres", muscle:"Quadriceps", compound:true },
  { name:"Front squat", type:"weight", cat:"Haltères/Barres", muscle:"Quadriceps", compound:true },
  { name:"Soulevé de terre", type:"weight", cat:"Haltères/Barres", muscle:"Dos/Jambes", compound:true },
  { name:"Soulevé de terre roumain", type:"weight", cat:"Haltères/Barres", muscle:"Ischio-jambiers", compound:true },
  { name:"Rowing barre", type:"weight", cat:"Haltères/Barres", muscle:"Dos", compound:true },
  { name:"Rowing haltère", type:"weight", cat:"Haltères/Barres", muscle:"Dos", compound:true },
  { name:"Développé militaire", type:"weight", cat:"Haltères/Barres", muscle:"Épaules", compound:true },
  { name:"Développé militaire haltères", type:"weight", cat:"Haltères/Barres", muscle:"Épaules", compound:true },
  { name:"Hip thrust", type:"weight", cat:"Haltères/Barres", muscle:"Fessiers", compound:true },
  { name:"Fentes haltères", type:"weight", cat:"Haltères/Barres", muscle:"Jambes", compound:true },

  // Haltères/Barres - Isolation
  { name:"Curl biceps barre", type:"weight", cat:"Haltères/Barres", muscle:"Biceps", compound:false },
  { name:"Curl biceps haltères", type:"weight", cat:"Haltères/Barres", muscle:"Biceps", compound:false },
  { name:"Curl marteau", type:"weight", cat:"Haltères/Barres", muscle:"Biceps", compound:false },
  { name:"Extension triceps barre", type:"weight", cat:"Haltères/Barres", muscle:"Triceps", compound:false },
  { name:"Barre au front", type:"weight", cat:"Haltères/Barres", muscle:"Triceps", compound:false },
  { name:"Élévations latérales", type:"weight", cat:"Haltères/Barres", muscle:"Épaules", compound:false },
  { name:"Élévations frontales", type:"weight", cat:"Haltères/Barres", muscle:"Épaules", compound:false },
  { name:"Oiseau haltères", type:"weight", cat:"Haltères/Barres", muscle:"Épaules arrière", compound:false },
  { name:"Écarté couché haltères", type:"weight", cat:"Haltères/Barres", muscle:"Pectoraux", compound:false },
  { name:"Shrugs", type:"weight", cat:"Haltères/Barres", muscle:"Trapèzes", compound:false },

  // Poids du corps
  { name:"Pompes", type:"bodyweight", cat:"Poids du corps", muscle:"Pectoraux", compound:true },
  { name:"Pompes diamant", type:"bodyweight", cat:"Poids du corps", muscle:"Triceps", compound:true },
  { name:"Pompes déclinées", type:"bodyweight", cat:"Poids du corps", muscle:"Pectoraux haut", compound:true },
  { name:"Tractions pronation", type:"bodyweight", cat:"Poids du corps", muscle:"Dos", compound:true },
  { name:"Tractions supination", type:"bodyweight", cat:"Poids du corps", muscle:"Dos/Biceps", compound:true },
  { name:"Dips", type:"bodyweight", cat:"Poids du corps", muscle:"Pectoraux/Triceps", compound:true },
  { name:"Dips triceps (banc)", type:"bodyweight", cat:"Poids du corps", muscle:"Triceps", compound:false },
  { name:"Squats poids du corps", type:"bodyweight", cat:"Poids du corps", muscle:"Quadriceps", compound:true },
  { name:"Pistol squat", type:"bodyweight", cat:"Poids du corps", muscle:"Quadriceps", compound:true },
  { name:"Fentes", type:"bodyweight", cat:"Poids du corps", muscle:"Jambes", compound:true },
  { name:"Gainage planche", type:"bodyweight", cat:"Poids du corps", muscle:"Abdominaux", compound:false },
  { name:"Crunchs", type:"bodyweight", cat:"Poids du corps", muscle:"Abdominaux", compound:false },
  { name:"Mountain climbers", type:"bodyweight", cat:"Poids du corps", muscle:"Cardio/Abdos", compound:true },
  { name:"Burpees", type:"bodyweight", cat:"Poids du corps", muscle:"Full body", compound:true },
  { name:"Relevé de jambes (barre)", type:"bodyweight", cat:"Poids du corps", muscle:"Abdominaux", compound:false },

  // Machines
  { name:"Presse à cuisses", type:"weight", cat:"Machines", muscle:"Quadriceps", compound:true },
  { name:"Leg extension", type:"weight", cat:"Machines", muscle:"Quadriceps", compound:false },
  { name:"Leg curl", type:"weight", cat:"Machines", muscle:"Ischio-jambiers", compound:false },
  { name:"Mollets machine", type:"weight", cat:"Machines", muscle:"Mollets", compound:false },
  { name:"Tirage vertical (poulie)", type:"weight", cat:"Machines", muscle:"Dos", compound:true },
  { name:"Tirage horizontal (poulie)", type:"weight", cat:"Machines", muscle:"Dos", compound:true },
  { name:"Poulie vis-à-vis", type:"weight", cat:"Machines", muscle:"Pectoraux", compound:false },
  { name:"Curl poulie basse", type:"weight", cat:"Machines", muscle:"Biceps", compound:false },
  { name:"Extension triceps poulie", type:"weight", cat:"Machines", muscle:"Triceps", compound:false },
  { name:"Élévations latérales machine", type:"weight", cat:"Machines", muscle:"Épaules", compound:false },
  { name:"Pec deck", type:"weight", cat:"Machines", muscle:"Pectoraux", compound:false },
  { name:"Abducteur machine", type:"weight", cat:"Machines", muscle:"Abducteurs", compound:false },
  { name:"Adducteur machine", type:"weight", cat:"Machines", muscle:"Adducteurs", compound:false },
  { name:"Smith machine squat", type:"weight", cat:"Machines", muscle:"Quadriceps", compound:true },
  { name:"Hack squat", type:"weight", cat:"Machines", muscle:"Quadriceps", compound:true },
]

// ─── PROGRAMME TRANSFORMATION 6 MOIS ─────────────────
const PROGRAM_PHASES = [
  {
    id: 1, title: "FONDATION & ACTIVATION", weeks: "Semaines 1–6", color: "#22c55e",
    goal: "Corriger la posture, activer les muscles dormants, poser les bases de l'hypertrophie",
    split: "FULL BODY × 4/semaine", splitDetail: "Lundi – Mercredi – Vendredi – Samedi",
    explanation: "On commence en full body pour maximiser la fréquence de stimulation de chaque muscle. À ton niveau actuel, chaque muscle a besoin d'être frappé 3-4×/semaine pour créer un signal de croissance fort.",
    workouts: [
      { day: "JOUR A — Push dominant", exercises: [
        { name:"Pompes diamant (échauffement)", sets:"2", reps:"10-12", rest:"45s", notes:"Activation triceps + pecs internes" },
        { name:"Développé couché barre 60kg", sets:"4", reps:"6-8", rest:"2min", notes:"Si trop lourd : 1-2 reps puis pause 10s, reprendre. Tempo 3-1-1" },
        { name:"Pompes pieds surélevés (sur chaise)", sets:"3", reps:"Max", rest:"90s", notes:"Focus haut des pecs — ton point faible #1" },
        { name:"Élévations latérales haltères", sets:"4", reps:"15-20", rest:"45s", notes:"Léger ! Coudes légèrement fléchis, monte jusqu'aux oreilles" },
        { name:"Dips sur chaises", sets:"3", reps:"Max", rest:"90s", notes:"Buste penché en avant = plus de pecs" },
        { name:"Extensions triceps haltère au-dessus de la tête", sets:"3", reps:"12-15", rest:"60s", notes:"Longue portion du triceps — donne du volume au bras" },
        { name:"Planche face + planche latérale", sets:"3", reps:"30s chaque", rest:"30s", notes:"Gainage pour corriger la posture" },
      ]},
      { day: "JOUR B — Pull dominant", exercises: [
        { name:"Rowing barre 60kg", sets:"4", reps:"8-10", rest:"2min", notes:"Dos bien plat, tire vers le nombril. PRIORITÉ #1 pour élargir ton dos" },
        { name:"Tractions australiennes (sous une table)", sets:"4", reps:"Max", rest:"90s", notes:"Si pas de barre de traction — sinon tractions pronation" },
        { name:"Curl biceps haltères", sets:"3", reps:"12-15", rest:"60s", notes:"Supination complète en haut, squeeze 1s" },
        { name:"Face pulls avec élastique ou haltères penché", sets:"4", reps:"15-20", rest:"45s", notes:"CRUCIAL pour ta posture — rotation externe" },
        { name:"Shrugs haltères", sets:"3", reps:"15", rest:"60s", notes:"Trapèzes — donne un look plus massif" },
        { name:"Curl marteau haltères", sets:"3", reps:"12", rest:"60s", notes:"Brachio-radial — épaisseur du bras" },
        { name:"Superman hold", sets:"3", reps:"30s", rest:"30s", notes:"Renforcement lombaires + correction posture" },
      ]},
      { day: "JOUR C — Legs & Épaules", exercises: [
        { name:"Squat barre 60kg", sets:"4", reps:"8-10", rest:"2min", notes:"Profond, talons au sol. Les jambes produisent de la testostérone" },
        { name:"Fentes marchées haltères", sets:"3", reps:"12/jambe", rest:"90s", notes:"Stabilité + quadriceps" },
        { name:"Soulevé de terre roumain barre", sets:"3", reps:"10-12", rest:"90s", notes:"Ischio-jambiers + fessiers + bas du dos" },
        { name:"Développé militaire haltères debout", sets:"4", reps:"10-12", rest:"90s", notes:"Épaules — debout pour engager le core" },
        { name:"Élévations latérales haltères", sets:"4", reps:"15-20", rest:"45s", notes:"Encore ! Tes épaules ont besoin de volume fréquent" },
        { name:"Mollets debout sur marche (une jambe)", sets:"4", reps:"20/jambe", rest:"30s", notes:"Full stretch en bas, squeeze en haut" },
        { name:"Pont fessier barre", sets:"3", reps:"15", rest:"60s", notes:"Hip thrust — puissance de la chaîne postérieure" },
      ]},
      { day: "JOUR D — Upper hypertrophie", exercises: [
        { name:"Pompes archer (une main plus avancée)", sets:"3", reps:"6-8/côté", rest:"90s", notes:"Progression vers la pompe une main — impressionnant et efficace" },
        { name:"Rowing un bras haltère", sets:"4", reps:"10-12", rest:"60s", notes:"Squeeze l'omoplate 1s en haut — épaisseur du dos" },
        { name:"Arnold press haltères", sets:"3", reps:"10-12", rest:"90s", notes:"Rotation complète — travaille les 3 faisceaux" },
        { name:"Pompes prise large tempo lent", sets:"3", reps:"8-10", rest:"90s", notes:"4 secondes en descente, 1s pause en bas, explosif en montée" },
        { name:"Curl concentré haltère", sets:"3", reps:"12/bras", rest:"45s", notes:"Pic du biceps — isolation pure" },
        { name:"Kickback triceps haltère", sets:"3", reps:"12-15", rest:"45s", notes:"Longue portion triceps" },
        { name:"L-sit hold (au sol ou sur chaises)", sets:"3", reps:"Max (objectif 15s)", rest:"60s", notes:"Core profond + compression hip flexor" },
      ]},
    ]
  },
  {
    id: 2, title: "VOLUME & SPÉCIALISATION", weeks: "Semaines 7–12", color: "#3b82f6",
    goal: "Augmenter le volume d'entraînement, spécialiser les points faibles (pecs, dos, épaules)",
    split: "PUSH / PULL / LEGS / UPPER × 5/semaine",
    splitDetail: "Lun Push – Mar Pull – Mer Repos – Jeu Legs – Ven Upper spé – Sam Repos – Dim optionnel",
    explanation: "Ton corps est maintenant adapté. On passe à 5 séances avec plus de volume. Les exercices changent pour continuer à surprendre les muscles. On ajoute des techniques d'intensification (drop sets, pauses).",
    workouts: [
      { day: "PUSH — Pecs & Triceps & Épaules avant", exercises: [
        { name:"Développé couché barre 60kg", sets:"5", reps:"5-6", rest:"2min30", notes:"On monte en intensité — poids lourd en premier" },
        { name:"Pompes déclinées (pieds très haut, ~60cm)", sets:"4", reps:"10-12", rest:"90s", notes:"Haut des pecs — change la hauteur vs Phase 1" },
        { name:"Écartés haltères au sol", sets:"3", reps:"12-15", rest:"60s", notes:"NOUVEAU — stretch profond des pecs au sol" },
        { name:"Élévations latérales : 3 positions", sets:"3", reps:"7+7+7", rest:"60s", notes:"7 en bas, 7 au milieu, 7 complètes = 1 série. Tri-set mécanique" },
        { name:"Pompes diamant → Pompes normales (drop set)", sets:"3", reps:"Max + Max", rest:"90s", notes:"Diamant jusqu'à l'échec, enchaîne en normal sans pause" },
        { name:"Overhead triceps extension barre 60kg", sets:"3", reps:"10-12", rest:"90s", notes:"Si trop lourd, utilise un haltère à deux mains" },
        { name:"Pompes pike (pseudo HSPU)", sets:"3", reps:"8-10", rest:"90s", notes:"Progression handstand push-up — deltoïdes avant" },
      ]},
      { day: "PULL — Dos & Biceps", exercises: [
        { name:"Tractions pronation (ou australiennes lestées)", sets:"5", reps:"Max", rest:"2min", notes:"Objectif : progresser vers 8-10 reps strictes" },
        { name:"Rowing barre 60kg — prise supination", sets:"4", reps:"8-10", rest:"2min", notes:"CHANGEMENT de prise vs Phase 1 — plus de biceps + bas des lats" },
        { name:"Rowing un bras haltère (lourd)", sets:"3", reps:"8-10", rest:"90s", notes:"Plus lourd que Phase 1 — autoriser un peu de triche" },
        { name:"Face pulls haltères penché", sets:"4", reps:"15-20", rest:"45s", notes:"Non négociable — continue pour la posture" },
        { name:"Curl barre 21s", sets:"3", reps:"21 (7+7+7)", rest:"90s", notes:"7 en bas, 7 en haut, 7 complètes. Technique mythique pour les biceps" },
        { name:"Reverse curl haltères", sets:"3", reps:"12-15", rest:"60s", notes:"NOUVEAU — avant-bras + brachio-radial" },
        { name:"Dead hang (suspension barre)", sets:"3", reps:"Max", rest:"60s", notes:"Décompression vertébrale + grip" },
      ]},
      { day: "LEGS — Force & Volume", exercises: [
        { name:"Squat barre 60kg — pause 2s en bas", sets:"4", reps:"6-8", rest:"2min30", notes:"NOUVEAU : pause squat — élimine le rebond, force pure" },
        { name:"Fentes bulgares haltères (pied arrière sur chaise)", sets:"4", reps:"10/jambe", rest:"90s", notes:"Remplace les fentes marchées — plus dur, plus efficace" },
        { name:"Soulevé de terre conventionnel barre 60kg", sets:"4", reps:"6-8", rest:"2min30", notes:"CHANGEMENT : conventionnel au lieu de roumain" },
        { name:"Sissy squat (poids du corps)", sets:"3", reps:"12-15", rest:"60s", notes:"NOUVEAU — quadriceps isolation sans machine" },
        { name:"Nordic curl (négatif assisté)", sets:"3", reps:"5-6 négatifs lents", rest:"90s", notes:"Ischio-jambiers — top exercice poids du corps" },
        { name:"Mollets assis avec haltères sur genoux", sets:"4", reps:"20", rest:"30s", notes:"Soléaire — change la position vs Phase 1" },
        { name:"Pistol squat assisté (tenir un meuble)", sets:"3", reps:"5-8/jambe", rest:"90s", notes:"Progression — objectif : pistol squat complet fin Phase 3" },
      ]},
      { day: "UPPER SPÉ — Points faibles", exercises: [
        { name:"Pompes prise ultra-large tempo 4-1-2", sets:"4", reps:"8-10", rest:"90s", notes:"Stretch maximal des pecs — tempo lent" },
        { name:"Tractions supination (chin-ups)", sets:"4", reps:"Max", rest:"2min", notes:"Lats + biceps — la meilleure traction pour les bras" },
        { name:"Élévations latérales isométrique", sets:"3", reps:"Hold 30s", rest:"60s", notes:"NOUVEAU : tiens en haut 30s — brûlure intense" },
        { name:"Svend press (presser un haltère entre les paumes)", sets:"3", reps:"15-20", rest:"45s", notes:"Isolation pecs internes — séparation pectorale" },
        { name:"Curl spider (penché en avant, bras pendants)", sets:"3", reps:"12-15", rest:"60s", notes:"NOUVEAU mouvement — angle différent pour le biceps" },
        { name:"Dips sur chaises — lesté (sac à dos)", sets:"3", reps:"8-10", rest:"90s", notes:"Progression : ajoute du poids dans un sac à dos" },
        { name:"Hollow body hold", sets:"3", reps:"30-45s", rest:"30s", notes:"Core anti-extension — V-taper visuel" },
      ]},
    ]
  },
  {
    id: 3, title: "FORCE & INTENSITÉ", weeks: "Semaines 13–18", color: "#f59e0b",
    goal: "Monter en force, techniques d'intensité avancées, consolider les gains",
    split: "UPPER / LOWER × 4/semaine + 1 séance pump",
    splitDetail: "Lun Upper Force – Mar Lower Force – Mer Repos – Jeu Upper Volume – Ven Lower Volume – Sam Pump arms/épaules – Dim Repos",
    explanation: "On change complètement le split pour surprendre le corps. Upper/Lower permet de mettre plus d'intensité par séance. La séance pump du samedi est optionnelle mais très efficace pour les bras et épaules — tes zones à développer.",
    workouts: [
      { day: "UPPER FORCE", exercises: [
        { name:"Développé couché barre 60kg — clusters", sets:"5", reps:"3+2+2", rest:"3min", notes:"3 reps, pose 15s, 2 reps, pose 15s, 2 reps = 1 série. Force maximale" },
        { name:"Rowing barre penché lourd", sets:"5", reps:"5-6", rest:"2min30", notes:"Le plus lourd possible — forme stricte" },
        { name:"Handstand push-ups au mur (ou pompes pike surélevées)", sets:"4", reps:"5-8", rest:"2min", notes:"Progression HSPU — épaules massives" },
        { name:"Tractions lestées (sac à dos)", sets:"4", reps:"5-6", rest:"2min", notes:"Si possible 5-10kg dans le sac" },
        { name:"Curl barre strict", sets:"3", reps:"8-10", rest:"90s", notes:"Dos contre le mur pour éliminer la triche" },
        { name:"Close grip floor press barre", sets:"3", reps:"8-10", rest:"90s", notes:"NOUVEAU — triceps + pecs internes au sol" },
      ]},
      { day: "LOWER FORCE", exercises: [
        { name:"Squat barre 60kg — 5×5", sets:"5", reps:"5", rest:"3min", notes:"Programme 5×5 classique — la base de la force" },
        { name:"Soulevé de terre barre — singles lourds", sets:"6", reps:"2-3", rest:"3min", notes:"Concentre-toi sur la technique parfaite" },
        { name:"Fentes bulgares haltères lourds", sets:"4", reps:"8/jambe", rest:"2min", notes:"Monte en charge vs Phase 2" },
        { name:"Nordic curl (négatif 5s)", sets:"4", reps:"4-6", rest:"2min", notes:"Plus lent = plus dur. Objectif : descente de 5s" },
        { name:"Pistol squat (moins d'assistance)", sets:"3", reps:"5-8/jambe", rest:"90s", notes:"Continue la progression" },
        { name:"Farmer walk haltères lourds", sets:"3", reps:"40m ou 45s", rest:"90s", notes:"Grip + trapèzes + core + stabilité totale" },
      ]},
      { day: "UPPER VOLUME", exercises: [
        { name:"Pompes archer", sets:"4", reps:"8-10/côté", rest:"90s", notes:"Tu devrais pouvoir en faire plus qu'en Phase 1" },
        { name:"Tractions pronation larges — myo reps", sets:"3", reps:"8 + 3+3+3", rest:"5s entre mini-sets", notes:"TECHNIQUE MYO-REPS : série de 8, puis mini-séries de 3 avec 5s repos" },
        { name:"Développé haltères au sol", sets:"4", reps:"12-15", rest:"60s", notes:"Volume sur les pecs — léger et contrôlé" },
        { name:"Rowing haltère unilatéral — 100 reps total", sets:"Min possible", reps:"100 total", rest:"Quand nécessaire", notes:"CHALLENGE : 100 reps par bras, le moins de pauses possible" },
        { name:"Élévations latérales drop set", sets:"3", reps:"10+10+10", rest:"90s", notes:"Lourd 10 reps → moyen 10 → léger 10 sans pause" },
        { name:"Curl 21s + Dips max — superset", sets:"3", reps:"21 + Max", rest:"90s", notes:"Biceps + triceps sans repos entre les deux" },
      ]},
      { day: "LOWER VOLUME", exercises: [
        { name:"Squat barre — 20 rep set", sets:"2", reps:"20", rest:"4min", notes:"WIDOWMAKER : 20 reps non-stop. Mental autant que physique" },
        { name:"Soulevé de terre roumain haltères", sets:"4", reps:"12-15", rest:"90s", notes:"Retour au roumain pour le volume" },
        { name:"Step-ups haltères (sur chaise haute)", sets:"3", reps:"12/jambe", rest:"90s", notes:"NOUVEAU mouvement — change le stimulus" },
        { name:"Sissy squat + Wall sit — superset", sets:"3", reps:"12 + 45s", rest:"90s", notes:"Quadriceps vont brûler" },
        { name:"Pont fessier barre", sets:"4", reps:"15-20", rest:"60s", notes:"Volume élevé — fessiers" },
        { name:"Mollets debout — 100 reps challenge", sets:"1", reps:"100 (pauses ok)", rest:"-", notes:"Un set de 100. Prends des pauses de 10s si besoin" },
      ]},
      { day: "PUMP ARMS & ÉPAULES (Samedi optionnel)", exercises: [
        { name:"Curl haltères alterné — 21s modifié", sets:"4", reps:"21", rest:"60s", notes:"Tout en supination, squeeze chaque rep" },
        { name:"Dips entre chaises — négatif 5s", sets:"4", reps:"6-8", rest:"90s", notes:"Descente ultra lente = plus de tension sur le triceps" },
        { name:"Élévations latérales partiel haut", sets:"4", reps:"20", rest:"45s", notes:"Partiels = tension constante sur le deltoïde latéral" },
        { name:"Curl marteau croisé (cross-body)", sets:"3", reps:"12/bras", rest:"45s", notes:"NOUVEAU angle — longue portion biceps" },
        { name:"Kickback triceps — pause 2s en haut", sets:"3", reps:"12-15", rest:"45s", notes:"Contraction peak du triceps" },
        { name:"Rear delt fly haltères penché", sets:"4", reps:"15-20", rest:"45s", notes:"Arrière d'épaule — look 3D" },
      ]},
    ]
  },
  {
    id: 4, title: "PEAK HYPERTROPHIE & DÉTAILS", weeks: "Semaines 19–24", color: "#ef4444",
    goal: "Maximiser l'hypertrophie, peaufiner les détails, photos finales",
    split: "PPL × 6/semaine (Push-Pull-Legs ×2)", splitDetail: "Fréquence max : chaque muscle 2×/semaine avec volume élevé",
    explanation: "La phase finale. Ton corps a maintenant 4 mois d'adaptation. On passe en PPL 6 jours pour maximiser le volume total. Les 2 dernières semaines, on réduit le volume pour un effet de 'supercompensation' avant tes photos finales.",
    workouts: [
      { day: "PUSH 1 — Force + Volume", exercises: [
        { name:"Développé couché barre — rest-pause", sets:"3", reps:"6 + 2 + 2", rest:"2min", notes:"6 reps, 15s pause, 2 reps, 15s, 2 reps" },
        { name:"Pompes déficit (mains sur haltères)", sets:"4", reps:"10-12", rest:"90s", notes:"NOUVEAU — stretch profond des pecs grâce au déficit" },
        { name:"Écartés haltères au sol + pompes (superset)", sets:"3", reps:"12 + Max", rest:"90s", notes:"Pré-fatigue les pecs puis pompes pour finir" },
        { name:"Handstand push-ups au mur", sets:"4", reps:"6-10", rest:"2min", notes:"Tu devrais être bien plus fort qu'au début" },
        { name:"Élévations latérales — 6 Ways", sets:"3", reps:"8", rest:"90s", notes:"AVANCÉ : devant + latéral + au-dessus + latéral + devant + bas = 1 rep" },
        { name:"JM press haltères au sol", sets:"3", reps:"10-12", rest:"60s", notes:"NOUVEAU — hybride entre extension et press = triceps énormes" },
        { name:"Pompes plyo (clap ou décollement)", sets:"3", reps:"8-10", rest:"90s", notes:"Explosivité — recrutement des fibres rapides" },
      ]},
      { day: "PULL 1 — Force + Volume", exercises: [
        { name:"Tractions lestées (sac à dos lourd)", sets:"5", reps:"5-6", rest:"2min30", notes:"Tu devrais pouvoir tracter avec 10-15kg en plus" },
        { name:"Rowing Meadows (barre dans un coin)", sets:"4", reps:"10-12/côté", rest:"90s", notes:"NOUVEAU : un bout de la barre dans un coin, tire de l'autre côté" },
        { name:"Face pulls + band pull-apart superset", sets:"4", reps:"15 + 15", rest:"45s", notes:"Posture parfaite à ce stade — on maintient" },
        { name:"Curl barre — négatif 4s", sets:"4", reps:"8-10", rest:"90s", notes:"Monte normal, descends en 4 secondes. Destruction des fibres" },
        { name:"Rowing inversé prise neutre sous table", sets:"3", reps:"Max", rest:"90s", notes:"Finisher dos" },
        { name:"Curl Zottman haltères", sets:"3", reps:"10-12", rest:"60s", notes:"NOUVEAU : monte en supination, descends en pronation = tout l'avant-bras" },
        { name:"Dead hang one arm (une main)", sets:"3", reps:"Max/main", rest:"60s", notes:"Grip extrême + stretch lat unilatéral" },
      ]},
      { day: "LEGS 1 — Force + Volume", exercises: [
        { name:"Squat barre — 4×8 tempo 3-1-0", sets:"4", reps:"8", rest:"2min30", notes:"3s en descente, 1s pause en bas, explosif en montée" },
        { name:"Soulevé de terre sumo (pieds larges)", sets:"4", reps:"6-8", rest:"2min30", notes:"CHANGEMENT : sumo pour varier le stimulus" },
        { name:"Fentes marchées haltères lourds", sets:"3", reps:"20 pas total", rest:"2min", notes:"Retour aux fentes marchées mais bien plus lourd" },
        { name:"Pistol squat (sans assistance)", sets:"3", reps:"5-8/jambe", rest:"90s", notes:"OBJECTIF ATTEINT si tu peux les faire sans aide" },
        { name:"Nordic curl (négatif complet lent)", sets:"4", reps:"5-6", rest:"90s", notes:"Vise la descente complète et contrôlée" },
        { name:"Mollets : 5 × 30 (debout)", sets:"5", reps:"30", rest:"30s", notes:"Volume brutal pour les mollets" },
      ]},
      { day: "PUSH 2 — Volume & Pump", exercises: [
        { name:"Pompes (100 reps challenge)", sets:"Min sets", reps:"100 total", rest:"Minimal", notes:"Objectif : moins de sets que la dernière fois" },
        { name:"Floor press haltères — drop set", sets:"3", reps:"8+8+8", rest:"90s", notes:"Lourd → moyen → léger sans pause" },
        { name:"Élévations latérales super slow (5s up, 5s down)", sets:"3", reps:"10", rest:"60s", notes:"Très léger — la brûlure sera insoutenable" },
        { name:"Push-up plus (pousse encore en haut)", sets:"3", reps:"12-15", rest:"60s", notes:"Active le serratus — look 'shredded' sur les côtes" },
        { name:"Dips lestés (sac à dos)", sets:"4", reps:"10-12", rest:"90s", notes:"Tu dois pouvoir en faire bien plus qu'au début" },
        { name:"Extension triceps overhead barre — 21s", sets:"3", reps:"21", rest:"90s", notes:"7 bas + 7 haut + 7 complet" },
      ]},
      { day: "PULL 2 — Volume & Pump", exercises: [
        { name:"Chin-ups max reps en 10 minutes", sets:"AMRAP", reps:"Max en 10min", rest:"Au besoin", notes:"Note ton total — objectif : battre ton record chaque semaine" },
        { name:"Rowing barre supination — myo reps", sets:"3", reps:"10+3+3+3", rest:"5s", notes:"Technique myo-reps pour le dos" },
        { name:"Rear delt fly + face pull superset", sets:"4", reps:"12+15", rest:"60s", notes:"Arrière d'épaule 3D" },
        { name:"Curl spider + curl marteau superset", sets:"4", reps:"10+10", rest:"60s", notes:"Double stimulation biceps sans repos" },
        { name:"Shrugs barre — hold 5s en haut", sets:"4", reps:"10", rest:"90s", notes:"Trapèzes : squeeze 5 secondes chaque rep" },
        { name:"Reverse curl barre lent", sets:"3", reps:"15", rest:"45s", notes:"Avant-bras — détail esthétique souvent négligé" },
      ]},
      { day: "LEGS 2 — Volume & Pump", exercises: [
        { name:"Squat goblet haltère — 3×20", sets:"3", reps:"20", rest:"2min", notes:"Haltère contre la poitrine — volume élevé" },
        { name:"Soulevé de terre roumain un jambe haltère", sets:"3", reps:"10/jambe", rest:"90s", notes:"NOUVEAU — équilibre + ischio isolation" },
        { name:"Sissy squat + Jump squat superset", sets:"3", reps:"12+10", rest:"90s", notes:"Isolation puis explosivité" },
        { name:"Pont fessier barre — pause 3s en haut", sets:"4", reps:"12", rest:"90s", notes:"Contraction max des fessiers" },
        { name:"Fentes bulgares — 100 reps challenge", sets:"Min", reps:"50/jambe", rest:"Au besoin", notes:"Mental test — le challenge des semaines finales" },
        { name:"Mollets : 10 × 10 (method GVT)", sets:"10", reps:"10", rest:"30s", notes:"German Volume Training pour les mollets" },
      ]},
    ]
  }
]

// Mapping: jour de la semaine (getDay: 0=Dim,1=Lun..6=Sam) → index du workout dans la phase
const PHASE_DAY_MAP = [
  { 1:0, 3:1, 5:2, 6:3 },           // Phase 0: Full Body x4 — Lun/Mer/Ven/Sam
  { 1:0, 2:1, 4:2, 5:3 },           // Phase 1: PPL+Upper/Lower — Lun/Mar/Jeu/Ven
  { 1:0, 2:1, 4:2, 5:3, 6:4 },     // Phase 2: Upper/Lower+Pump — Lun/Mar/Jeu/Ven/Sam
  { 1:0, 2:1, 3:2, 4:3, 5:4, 6:5 } // Phase 3: PPL x2 — Lun→Sam
]

const PHASE_DAY_NAMES = [
  ['Lundi', 'Mercredi', 'Vendredi', 'Samedi'],
  ['Lundi', 'Mardi', 'Jeudi', 'Vendredi'],
  ['Lundi', 'Mardi', 'Jeudi', 'Vendredi', 'Samedi'],
  ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
]

const PROGRAM_ANALYSIS = {
  weaknesses: [
    { area:"Pectoraux", detail:"Plats et peu développés — priorité #1. Le haut des pecs en particulier manque de volume", priority:true },
    { area:"Dos / Lats", detail:"Dos plat vu de derrière, peu de largeur. Les lats ne créent pas de V-shape", priority:true },
    { area:"Épaules (deltoïdes latéraux)", detail:"Épaules étroites, les deltoïdes latéraux sont sous-développés", priority:true },
    { area:"Bras (biceps + triceps)", detail:"Bras fins, manque de volume global — les triceps en particulier (2/3 du volume du bras)" },
    { area:"Posture", detail:"Légère projection de la tête en avant et épaules arrondies — les face pulls et le travail du dos corrigeront ça" },
    { area:"Trapèzes", detail:"Peu visibles — contribuent au look 'massif' vu de face" },
  ],
  strengths: [
    { area:"Taux de gras", detail:"Relativement sec — idéal pour une prise de masse propre, les résultats seront visibles rapidement" },
    { area:"Proportions de base", detail:"Bonne structure osseuse, clavicules correctes — le potentiel pour un V-taper est là" },
    { area:"Jambes", detail:"Base correcte sur les jambes, pas de déséquilibre flagrant bas du corps" },
  ]
}

const PROGRAM_NUTRITION = {
  target: "Surplus calorique de +300-400 kcal pour une prise de masse propre",
  calories: "~2600-2800 kcal/jour",
  macros: [
    { name:"Protéines", amount:"160-180g/jour", detail:"~2g/kg. Poulet, œufs, thon, whey, lentilles" },
    { name:"Glucides", amount:"300-350g/jour", detail:"Riz, patates douces, avoine, fruits, pain complet" },
    { name:"Lipides", amount:"70-80g/jour", detail:"Huile d'olive, amandes, avocat, beurre de cacahuète" },
  ],
  timing: [
    "Pré-training (1h30 avant) : Repas riche en glucides + protéines modérées",
    "Post-training (dans l'heure) : Protéines rapides (whey) + glucides rapides (banane, riz blanc)",
    "Avant de dormir : Caséine ou fromage blanc — protéines lentes pour la récupération nocturne"
  ]
}

const PROGRAM_DELOAD = "Toutes les 4 semaines (S4, S8, S12, S16, S20) : réduis le volume de 40% (moins de séries) mais garde la même charge. Les semaines 23-24 sont un deload progressif pour tes photos finales."

const MEAL_TYPES = ["Petit-déjeuner", "Déjeuner", "Collation", "Dîner"]
const GOALS = ["Prise de masse", "Sèche", "Maintien"]

// ─── MAIN APP ──────────────────────────────────────────
export default function App() {
  const { user, token, logout } = useAuth()
  const [page, setPage] = useState('dashboard')

  // All data persisted to backend via useApiState
  const [settings, setSettings] = useApiState(token, 'settings', {
    weight: 75, goal: 'Prise de masse', calories: 2800, protein: 150, carbs: 350, fat: 80, unit: 'kg'
  })
  const [meals, setMeals] = useApiState(token, 'meals', {})
  const [workouts, setWorkouts] = useApiState(token, 'workouts', {})
  const [programs, setPrograms] = useApiState(token, 'programs', [])
  const [photos, setPhotos] = useApiState(token, 'photos', [])
  const [weights, setWeights] = useApiState(token, 'weights', [])
  const [notes, setNotes] = useApiState(token, 'notes', {})
  const [customFoods, setCustomFoods] = useApiState(token, 'custom-foods', [])
  const [customExercises, setCustomExercises] = useApiState(token, 'custom-exercises', [])
  const [completedSessions, setCompletedSessions] = useApiState(token, 'completed-sessions', {})

  // ─── GLOBAL DAY SELECTOR ──────────────────────────────
  const [selectedDate, setSelectedDate] = useState(today())
  const isToday = selectedDate === today()

  const allFoods = useMemo(() => [...FOODS, ...customFoods], [customFoods])
  const allExercises = useMemo(() => [...EXERCISES, ...customExercises], [customExercises])

  const todayMeals = meals[selectedDate] || { "Petit-déjeuner": [], "Déjeuner": [], "Collation": [], "Dîner": [] }
  const todayWorkout = workouts[selectedDate] || []

  const getTodayTotals = useCallback(() => {
    const m = meals[selectedDate] || {}
    let cal = 0, p = 0, g = 0, l = 0
    Object.values(m).flat().forEach(item => {
      const r = item.qty / 100
      cal += item.cal * r; p += item.p * r; g += item.g * r; l += item.l * r
    })
    return { cal: Math.round(cal), p: Math.round(p), g: Math.round(g), l: Math.round(l) }
  }, [meals, selectedDate])

  const getStreak = useCallback(() => {
    let streak = 0
    let d = new Date()
    while (true) {
      const ds = toDateStr(d)
      if (workouts[ds] && workouts[ds].length > 0) {
        streak++
        d.setDate(d.getDate() - 1)
      } else break
    }
    return streak
  }, [workouts])

  const prevDay = () => {
    const d = new Date(selectedDate + 'T12:00:00')
    d.setDate(d.getDate() - 1)
    setSelectedDate(toDateStr(d))
  }
  const nextDay = () => {
    const d = new Date(selectedDate + 'T12:00:00')
    d.setDate(d.getDate() + 1)
    setSelectedDate(toDateStr(d))
  }
  const goToday = () => setSelectedDate(today())

  // Show login/register if not authenticated (placed after all hooks)
  if (!user) return <AuthPage />

  const onReset = async () => {
    if (!confirm('Supprimer toutes les données ? Cette action est irréversible.')) return
    await fetch('/api/user/data', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } }).catch(() => {})
    logout()
  }

  const props = { settings, setSettings, meals, setMeals, workouts, setWorkouts, programs, setPrograms, photos, setPhotos, weights, setWeights, notes, setNotes, customFoods, setCustomFoods, customExercises, setCustomExercises, completedSessions, setCompletedSessions, allFoods, allExercises, todayMeals, todayWorkout, getTodayTotals, getStreak, logout, onReset, user, selectedDate, isToday }

  const pages = {
    dashboard: <Dashboard {...props} />,
    nutrition: <Nutrition {...props} />,
    training: <Training {...props} />,
    programme: <MyProgram />,
    photos: <Photos {...props} />,
    history: <History {...props} />,
    settings: <SettingsPage {...props} />,
  }

  return (
    <div className="flex flex-col min-h-screen min-h-[100dvh] overflow-x-hidden" style={{background:'var(--bg)'}}>
      <div className="flex-1 pb-20 overflow-y-auto overflow-x-hidden">
        <div className="w-full mx-auto max-w-2xl px-4 py-4">
          {/* Global day selector */}
          {['dashboard','nutrition','training'].includes(page) && (
            <div className="flex items-center justify-between mb-4 rounded-2xl px-2 py-2" style={{background:'var(--surface)', border:'1px solid var(--border)'}}>
              <button onClick={prevDay} className="w-10 h-10 rounded-xl flex items-center justify-center transition-all active:scale-95"
                style={{background:'rgba(255,255,255,0.05)', color:'var(--text)'}}>
                <ChevronLeft size={18} />
              </button>
              <button onClick={goToday} className="flex flex-col items-center gap-0.5 px-4 py-1 rounded-xl transition-all active:scale-95"
                style={{background: isToday ? 'rgba(0,200,255,0.1)' : 'transparent'}}>
                <span className="text-sm font-bold" style={{color: isToday ? 'var(--accent)' : 'var(--text)'}}>{fmtFull(selectedDate)}</span>
                {!isToday && <span className="text-[10px] font-medium" style={{color:'var(--accent)'}}>Revenir à aujourd'hui</span>}
              </button>
              <button onClick={nextDay} className="w-10 h-10 rounded-xl flex items-center justify-center transition-all active:scale-95"
                style={{background:'rgba(255,255,255,0.05)', color:'var(--text)'}}>
                <ChevronRight size={18} />
              </button>
            </div>
          )}
          {pages[page]}
        </div>
      </div>
      <nav className="fixed bottom-0 left-0 right-0 z-50" style={{background:'rgba(7,7,15,0.94)', backdropFilter:'blur(20px)', borderTop:'1px solid rgba(255,255,255,0.06)'}}>
        <div className="w-full max-w-2xl mx-auto px-1 flex justify-around items-center h-[60px]">
          {[
            { id:'dashboard', icon: Home, label:'Accueil' },
            { id:'nutrition', icon: Utensils, label:'Nutrition' },
            { id:'training', icon: Dumbbell, label:'Training' },
            { id:'programme', icon: BookOpen, label:'Prog.' },
            { id:'photos', icon: Camera, label:'Photos' },
            { id:'history', icon: CalendarDays, label:'Journal' },
            { id:'settings', icon: Settings, label:'Réglages' },
          ].map(({ id, icon: Icon, label }) => (
            <button key={id} onClick={() => setPage(id)}
              className="flex flex-col items-center gap-1 py-2 px-2 rounded-xl transition-all duration-150"
              style={{color: page === id ? 'var(--accent)' : 'var(--text-3)'}}>
              <Icon size={20} strokeWidth={page === id ? 2.5 : 1.5} />
              <span className="text-[9px] font-semibold uppercase tracking-wide">{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}

// ─── SHARED COMPONENTS ──────────────────────────────────
function Card({ children, className = '', style }) {
  return (
    <div className={`rounded-2xl p-4 overflow-hidden ${className}`}
      style={{ background: 'var(--surface)', border: '1px solid var(--border)', ...style }}>
      {children}
    </div>
  )
}

function ProgressBar({ value, max, color = 'var(--accent)', height = 5, label }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0
  return (
    <div>
      {label && (
        <div className="flex justify-between mb-1.5" style={{ fontSize: 11, color: 'var(--text-2)' }}>
          <span>{label}</span>
          <span className="tabular-nums">{Math.round(value)}/{max}</span>
        </div>
      )}
      <div className="w-full rounded-full overflow-hidden" style={{ height, background: 'rgba(255,255,255,0.05)' }}>
        <div className="h-full rounded-full transition-all duration-700 ease-out"
          style={{ width: `${pct}%`, background: color, boxShadow: `0 0 8px ${color}80` }} />
      </div>
    </div>
  )
}

function Modal({ open, onClose, title, children }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(12px)' }} />
      <div className="relative rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[85vh] overflow-hidden flex flex-col"
        style={{ background: 'var(--surface)', border: '1px solid rgba(255,255,255,0.08)' }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-xl transition-colors"
            style={{ color: 'var(--text-2)', background: 'rgba(255,255,255,0.05)' }}>
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  )
}

function Btn({ children, onClick, variant = 'primary', className = '', small, disabled }) {
  const base = small ? 'px-3 py-2 text-sm rounded-xl' : 'px-5 py-3 rounded-2xl text-[15px]'
  const styles = {
    primary: { background: 'var(--accent)', color: '#000', fontWeight: 700 },
    secondary: { background: 'rgba(255,255,255,0.06)', color: 'var(--text)', border: '1px solid rgba(255,255,255,0.1)', fontWeight: 600 },
    danger: { background: 'rgba(255,77,109,0.15)', color: 'var(--red)', border: '1px solid rgba(255,77,109,0.2)', fontWeight: 600 },
    blue: { background: 'var(--blue)', color: '#fff', fontWeight: 700 },
  }
  return (
    <button onClick={onClick} disabled={disabled}
      className={`${base} transition-all duration-150 disabled:opacity-40 active:scale-[0.97] ${className}`}
      style={styles[variant]}>
      {children}
    </button>
  )
}

function Input({ label, ...props }) {
  return (
    <div>
      {label && (
        <label className="block mb-1.5 uppercase tracking-wider font-semibold"
          style={{ fontSize: 10, color: 'var(--text-2)' }}>
          {label}
        </label>
      )}
      <input {...props}
        className={`w-full rounded-xl px-4 py-3 transition-colors ${props.className || ''}`}
        style={{
          background: 'var(--surface-2)',
          border: '1px solid rgba(255,255,255,0.08)',
          color: 'var(--text)',
          outline: 'none',
          ...(props.style || {})
        }}
        onFocus={e => { e.target.style.borderColor = 'rgba(0,200,255,0.5)' }}
        onBlur={e => { e.target.style.borderColor = 'rgba(255,255,255,0.08)' }}
      />
    </div>
  )
}

// ─── DASHBOARD ──────────────────────────────────────────
function Dashboard({ settings, getTodayTotals, getStreak, workouts, weights, selectedDate, completedSessions }) {
  const totals = getTodayTotals()
  const streak = getStreak()
  const todayW = workouts[selectedDate || today()] || []
  const currentWeight = weights.length > 0 ? weights[weights.length - 1].value : settings.weight

  const last7 = useMemo(() => {
    const d = []
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(); dt.setDate(dt.getDate() - i)
      const ds = toDateStr(dt)
      const w = weights.find(w => w.date === ds)
      d.push({ date: ds, value: w ? w.value : null })
    }
    return d
  }, [weights])

  const weightRange = useMemo(() => {
    const vals = last7.filter(d => d.value).map(d => d.value)
    if (vals.length === 0) return { min: currentWeight - 2, max: currentWeight + 2 }
    return { min: Math.min(...vals) - 1, max: Math.max(...vals) + 1 }
  }, [last7, currentWeight])

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pt-1 gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight truncate" style={{color:'var(--text)'}}>365 Pour Percer</h1>
          <p className="text-xs mt-0.5" style={{color:'var(--text-2)'}}>{fmtFull(selectedDate || today())}</p>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl shrink-0"
          style={{background:'rgba(255,160,64,0.1)', border:'1px solid rgba(255,160,64,0.2)'}}>
          <Flame size={16} style={{color:'#ffa040'}} />
          <span className="font-bold text-lg tabular-nums" style={{color:'var(--text)'}}>{streak}</span>
          <span className="text-xs" style={{color:'rgba(255,160,64,0.6)'}}>j.</span>
        </div>
      </div>

      {/* Calories */}
      <Card>
        <p className="uppercase tracking-wider font-semibold mb-3" style={{fontSize:10, color:'var(--text-2)'}}>Calories du jour</p>
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-3xl font-bold tabular-nums"
              style={{color: totals.cal >= settings.calories ? 'var(--green)' : 'var(--text)'}}>
              {totals.cal}
            </span>
            <span className="text-xs" style={{color:'var(--text-2)'}}>/ {settings.calories} kcal</span>
          </div>
          <div className="text-right shrink-0 ml-3">
            <div style={{fontSize:10, color:'var(--text-2)'}}>Restant</div>
            <div className="text-lg font-bold tabular-nums" style={{color:'var(--accent)'}}>
              {Math.max(0, settings.calories - totals.cal)}
            </div>
          </div>
        </div>
        <ProgressBar value={totals.cal} max={settings.calories} color="var(--accent)" />
        <div className="grid grid-cols-3 gap-2 mt-4">
          {[
            { label: 'Prot.', val: totals.p, max: settings.protein, color: 'var(--green)' },
            { label: 'Gluc.', val: totals.g, max: settings.carbs, color: 'var(--orange)' },
            { label: 'Lip.', val: totals.l, max: settings.fat, color: 'var(--blue)' },
          ].map(m => (
            <div key={m.label} className="rounded-xl p-2.5" style={{background:'rgba(255,255,255,0.03)'}}>
              <div className="uppercase tracking-wider mb-1.5" style={{fontSize:9, color:'var(--text-2)'}}>{m.label}</div>
              <div className="font-bold tabular-nums" style={{fontSize:15, color: m.color}}>
                {m.val}<span className="text-[10px] font-normal ml-0.5" style={{color:'var(--text-2)'}}>/{m.max}g</span>
              </div>
              <div className="mt-1.5"><ProgressBar value={m.val} max={m.max} color={m.color} height={3} /></div>
            </div>
          ))}
        </div>
      </Card>

      {/* Entraînement */}
      <Card>
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{background:'rgba(91,141,238,0.12)'}}>
            <Dumbbell size={17} style={{color:'var(--blue)'}} />
          </div>
          <span className="text-sm font-semibold uppercase tracking-wide" style={{color:'var(--text)'}}>Entraînement du jour</span>
        </div>
        {completedSessions?.[selectedDate || today()] ? (
          <div className="flex items-center gap-3 py-2 px-3 rounded-xl" style={{background:'rgba(0,230,118,0.08)'}}>
            <CheckCircle2 size={20} style={{color:'var(--green)'}} />
            <div>
              <p className="text-sm font-bold" style={{color:'var(--green)'}}>Séance terminée</p>
              <p className="text-[10px]" style={{color:'var(--text-2)'}}>{todayW.length} exercices complétés</p>
            </div>
          </div>
        ) : todayW.length > 0 ? (
          <div className="space-y-2">
            {todayW.slice(0, 3).map((ex, i) => (
              <div key={i} className="flex items-center justify-between rounded-xl px-3 py-2.5"
                style={{background:'rgba(255,255,255,0.03)'}}>
                <span className="text-sm" style={{color:'var(--text)'}}>{ex.name}</span>
                <span className="text-xs font-semibold" style={{color:'var(--blue)'}}>
                  {ex.sets?.length || 0} séries
                </span>
              </div>
            ))}
            {todayW.length > 3 && <p className="text-xs pl-1" style={{color:'var(--text-3)'}}>+{todayW.length - 3} exercices</p>}
          </div>
        ) : (
          <p className="text-sm text-center py-3" style={{color:'var(--text-3)'}}>Aucun entraînement aujourd'hui</p>
        )}
      </Card>

      {/* Poids */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{background:'rgba(179,136,255,0.12)'}}>
              <Weight size={17} style={{color:'var(--purple)'}} />
            </div>
            <span className="text-sm font-semibold uppercase tracking-wide" style={{color:'var(--text)'}}>Poids corporel</span>
          </div>
          <span className="text-xl font-bold tabular-nums shrink-0" style={{color:'var(--text)'}}>
            {currentWeight} <span className="text-xs font-normal" style={{color:'var(--text-2)'}}>{settings.unit}</span>
          </span>
        </div>
        <div className="h-20 flex items-end gap-1.5">
          {last7.map((d, i) => {
            const h = d.value ? ((d.value - weightRange.min) / (weightRange.max - weightRange.min)) * 100 : 0
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full rounded-t relative" style={{ height: 60, background:'rgba(255,255,255,0.04)' }}>
                  {d.value && (
                    <div className="absolute bottom-0 w-full rounded-t transition-all duration-500"
                      style={{ height: `${Math.max(h, 10)}%`, background:'rgba(179,136,255,0.45)', boxShadow:'0 0 6px rgba(179,136,255,0.4)' }} />
                  )}
                </div>
                <span style={{fontSize:9, color:'var(--text-3)'}}>
                  {new Date(d.date + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'narrow' })}
                </span>
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}

// ─── NUTRITION ──────────────────────────────────────────
function Nutrition({ settings, meals, setMeals, allFoods, customFoods, setCustomFoods, getTodayTotals, selectedDate }) {
  const [search, setSearch] = useState('')
  const [selectedMeal, setSelectedMeal] = useState(null)
  const [selectedFood, setSelectedFood] = useState(null)
  const [qty, setQty] = useState(100)
  const [showAdd, setShowAdd] = useState(false)
  const [showInfo, setShowInfo] = useState(null)
  const [newFood, setNewFood] = useState({ name:'', cal:0, p:0, g:0, l:0, f:0, avantages:'', moment:'', cat:'Personnalisé' })

  const d = selectedDate || today()
  const dayMeals = meals[d] || { "Petit-déjeuner": [], "Déjeuner": [], "Collation": [], "Dîner": [] }
  const totals = getTodayTotals()

  const filtered = useMemo(() => fuzzySearch(allFoods, search), [search, allFoods])

  const addFood = () => {
    if (!selectedFood || !selectedMeal) return
    const updated = { ...dayMeals }
    if (!updated[selectedMeal]) updated[selectedMeal] = []
    updated[selectedMeal] = [...updated[selectedMeal], { ...selectedFood, qty }]
    setMeals({ ...meals, [d]: updated })
    setSelectedFood(null); setSearch(''); setQty(100); setSelectedMeal(null)
  }

  const removeFood = (mealType, idx) => {
    const updated = { ...dayMeals }
    updated[mealType] = updated[mealType].filter((_, i) => i !== idx)
    setMeals({ ...meals, [d]: updated })
  }

  const addCustomFood = () => {
    if (!newFood.name.trim()) return
    setCustomFoods([...customFoods, newFood])
    setNewFood({ name:'', cal:0, p:0, g:0, l:0, f:0, avantages:'', moment:'', cat:'Personnalisé' })
    setShowAdd(false)
  }

  const MEAL_ICONS = { "Petit-déjeuner": Coffee, "Déjeuner": Sun, "Collation": Leaf, "Dîner": Moon }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-2xl font-bold tracking-tight" style={{color:'var(--text)'}}>Nutrition</h2>
        <Btn small variant="secondary" onClick={() => setShowAdd(true)}>
          <Plus size={14} className="inline mr-1" />Aliment perso
        </Btn>
      </div>

      {/* Résumé calories */}
      <Card>
        <div className="flex items-end justify-between mb-3">
          <div>
            <p className="uppercase tracking-wider font-semibold mb-0.5" style={{fontSize:10, color:'var(--text-2)'}}>Total du jour</p>
            <span className="text-3xl font-bold tabular-nums" style={{color:'var(--text)'}}>{totals.cal}</span>
            <span className="text-sm ml-1.5" style={{color:'var(--text-2)'}}>/ {settings.calories} kcal</span>
          </div>
        </div>
        <ProgressBar value={totals.cal} max={settings.calories} color="var(--accent)" />
        <div className="flex justify-around mt-4">
          {[
            { label:'P', val: totals.p, max: settings.protein, color:'var(--green)' },
            { label:'G', val: totals.g, max: settings.carbs, color:'var(--orange)' },
            { label:'L', val: totals.l, max: settings.fat, color:'var(--blue)' },
          ].map(m => (
            <div key={m.label} className="text-center">
              <span className="font-bold tabular-nums text-lg" style={{color: m.color}}>{m.val}g</span>
              <span className="text-xs ml-1" style={{color:'var(--text-3)'}}>/{m.max}</span>
              <div className="text-xs mt-0.5" style={{color:'var(--text-2)'}}>{m.label}</div>
            </div>
          ))}
        </div>
      </Card>

      {/* Repas */}
      {MEAL_TYPES.map(mealType => {
        const MealIcon = MEAL_ICONS[mealType] || Utensils
        const items = dayMeals[mealType] || []
        const mealCal = items.reduce((s, i) => s + (i.cal * i.qty / 100), 0)
        return (
          <Card key={mealType}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{background:'rgba(0,200,255,0.1)'}}>
                  <MealIcon size={16} style={{color:'var(--accent)'}} />
                </div>
                <div>
                  <h3 className="font-semibold text-sm" style={{color:'var(--text)'}}>{mealType}</h3>
                  <span style={{fontSize:11, color:'var(--text-2)'}}>{Math.round(mealCal)} kcal</span>
                </div>
              </div>
              <button onClick={() => { setSelectedMeal(mealType); setSearch('') }}
                className="w-10 h-10 rounded-xl flex items-center justify-center transition-all active:scale-95"
                style={{background:'var(--accent)', color:'#000'}}>
                <Plus size={20} />
              </button>
            </div>
            {items.length > 0 ? (
              <div className="space-y-2">
                {items.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between rounded-xl px-3 py-2.5"
                    style={{background:'rgba(255,255,255,0.03)'}}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm truncate" style={{color:'var(--text)'}}>{item.name}</span>
                        <button onClick={() => setShowInfo(item)} style={{color:'var(--text-3)'}} className="shrink-0">
                          <Info size={13} />
                        </button>
                      </div>
                      <span style={{fontSize:11, color:'var(--text-2)'}}>
                        {item.unit ? `${Math.round(item.qty / item.unit.grams)} ${item.unit.name}${Math.round(item.qty / item.unit.grams) > 1 ? 's' : ''}` : `${item.qty}g`} — {Math.round(item.cal * item.qty / 100)} kcal
                      </span>
                    </div>
                    <button onClick={() => removeFood(mealType, idx)} className="ml-2 p-1.5 rounded-lg transition-colors"
                      style={{color:'var(--text-3)'}}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-center py-2" style={{color:'var(--text-3)'}}>Aucun aliment — appuie sur +</p>
            )}
          </Card>
        )
      })}

      {/* Search modal */}
      <Modal open={selectedMeal !== null && !selectedFood} onClose={() => setSelectedMeal(null)} title={`Ajouter — ${selectedMeal}`}>
        <div className="space-y-3">
          <div className="relative">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2" style={{color:'var(--text-3)'}} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un aliment..."
              className="w-full rounded-xl pl-10 pr-4 py-3 text-sm"
              style={{background:'var(--surface-2)', border:'1px solid rgba(255,255,255,0.08)', color:'var(--text)', outline:'none'}}
              autoFocus />
          </div>
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {filtered.map((f, i) => (
              <button key={i} onClick={() => { setSelectedFood(f); setQty(f.unit ? f.unit.grams : 100) }}
                className="w-full text-left flex items-center justify-between rounded-xl px-3 py-3 transition-all active:scale-[0.98]"
                style={{background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.04)'}}>
                <div>
                  <div className="text-sm font-medium" style={{color:'var(--text)'}}>{f.name}</div>
                  <div style={{fontSize:11, color:'var(--text-2)'}}>{f.cat}</div>
                </div>
                <span className="text-xs font-semibold tabular-nums" style={{color:'var(--accent)'}}>{f.cal} kcal</span>
              </button>
            ))}
            {search.trim() && filtered.length === 0 && (
              <p className="text-sm text-center py-6" style={{color:'var(--text-3)'}}>Aucun résultat</p>
            )}
          </div>
        </div>
      </Modal>

      {/* Quantity modal */}
      <Modal open={!!selectedFood} onClose={() => setSelectedFood(null)} title={selectedFood?.name || ''}>
        {selectedFood && (() => {
          const isUnit = !!selectedFood.unit
          const unitGrams = selectedFood.unit?.grams || 100
          const unitName = selectedFood.unit?.name || 'g'
          const unitCount = isUnit ? Math.round(qty / unitGrams) : qty
          return (
          <div className="space-y-4">
            <div className="text-center">
              {isUnit ? (
                <>
                  <div className="flex items-center justify-center gap-4">
                    <button onClick={() => setQty(Math.max(unitGrams, qty - unitGrams))}
                      className="w-14 h-14 rounded-2xl flex items-center justify-center transition-all active:scale-95 text-xl font-bold"
                      style={{background:'rgba(255,255,255,0.06)', color:'var(--text)'}}>
                      <Minus size={22} />
                    </button>
                    <div>
                      <div className="text-4xl font-black tabular-nums" style={{color:'var(--accent)'}}>{unitCount}</div>
                    </div>
                    <button onClick={() => setQty(qty + unitGrams)}
                      className="w-14 h-14 rounded-2xl flex items-center justify-center transition-all active:scale-95 text-xl font-bold"
                      style={{background:'rgba(255,255,255,0.06)', color:'var(--text)'}}>
                      <Plus size={22} />
                    </button>
                  </div>
                  <span className="text-sm mt-2 block font-medium" style={{color:'var(--text-2)'}}>{unitCount > 1 ? unitName + 's' : unitName} ({qty}g)</span>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-center gap-4">
                    <button onClick={() => setQty(Math.max(10, qty - 10))}
                      className="w-12 h-12 rounded-2xl flex items-center justify-center transition-all active:scale-95"
                      style={{background:'rgba(255,255,255,0.06)', color:'var(--text)'}}>
                      <Minus size={20} />
                    </button>
                    <input type="number" value={qty} onChange={e => setQty(Number(e.target.value))}
                      className="w-24 rounded-2xl text-center py-3 text-2xl font-bold"
                      style={{background:'var(--surface-2)', border:'1px solid rgba(0,200,255,0.3)', color:'var(--text)', outline:'none'}} />
                    <button onClick={() => setQty(qty + 10)}
                      className="w-12 h-12 rounded-2xl flex items-center justify-center transition-all active:scale-95"
                      style={{background:'rgba(255,255,255,0.06)', color:'var(--text)'}}>
                      <Plus size={20} />
                    </button>
                  </div>
                  <span className="text-xs mt-1 block" style={{color:'var(--text-2)'}}>grammes</span>
                </>
              )}
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label:'Kcal', val: Math.round(selectedFood.cal * qty / 100), color:'var(--accent)' },
                { label:'Prot.', val: `${Math.round(selectedFood.p * qty / 100)}g`, color:'var(--green)' },
                { label:'Gluc.', val: `${Math.round(selectedFood.g * qty / 100)}g`, color:'var(--orange)' },
                { label:'Lip.', val: `${Math.round(selectedFood.l * qty / 100)}g`, color:'var(--blue)' },
              ].map(n => (
                <div key={n.label} className="rounded-xl py-2.5" style={{background:'rgba(255,255,255,0.04)'}}>
                  <div style={{fontSize:10, color:'var(--text-2)'}}>{n.label}</div>
                  <div className="font-bold tabular-nums" style={{color: n.color}}>{n.val}</div>
                </div>
              ))}
            </div>
            {selectedFood.avantages && (
              <div className="rounded-xl p-3" style={{background:'rgba(0,230,118,0.08)', border:'1px solid rgba(0,230,118,0.15)'}}>
                <Zap size={12} className="inline mr-1" style={{color:'var(--green)'}} />
                <span style={{fontSize:12, color:'var(--green)'}}>{selectedFood.avantages}</span>
              </div>
            )}
            <Btn onClick={addFood} className="w-full">Ajouter au repas</Btn>
          </div>
          )})()}
      </Modal>

      {/* Info modal */}
      <Modal open={!!showInfo} onClose={() => setShowInfo(null)} title={showInfo?.name || ''}>
        {showInfo && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl p-3" style={{background:'rgba(255,255,255,0.04)'}}>
                <span style={{fontSize:11, color:'var(--text-2)'}}>Calories</span>
                <div className="font-bold mt-1" style={{color:'var(--text)'}}>{showInfo.cal} kcal/100g</div>
              </div>
              <div className="rounded-xl p-3" style={{background:'rgba(255,255,255,0.04)'}}>
                <span style={{fontSize:11, color:'var(--text-2)'}}>Fibres</span>
                <div className="font-bold mt-1" style={{color:'var(--text)'}}>{showInfo.f}g/100g</div>
              </div>
            </div>
            {showInfo.avantages && (
              <div className="rounded-xl p-3" style={{background:'rgba(0,230,118,0.08)', border:'1px solid rgba(0,230,118,0.15)'}}>
                <Zap size={13} className="inline mr-1" style={{color:'var(--green)'}} />
                <span style={{fontSize:12, color:'var(--green)'}}>{showInfo.avantages}</span>
              </div>
            )}
            {showInfo.moment && (
              <div className="rounded-xl p-3" style={{background:'rgba(91,141,238,0.08)', border:'1px solid rgba(91,141,238,0.15)'}}>
                <Clock size={13} className="inline mr-1" style={{color:'var(--blue)'}} />
                <span style={{fontSize:12, color:'var(--blue)'}}>Meilleur moment : {showInfo.moment}</span>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Add custom food */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Nouvel aliment">
        <div className="space-y-3">
          <Input label="Nom" value={newFood.name} onChange={e => setNewFood({ ...newFood, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Calories/100g" type="number" value={newFood.cal} onChange={e => setNewFood({ ...newFood, cal: +e.target.value })} />
            <Input label="Protéines (g)" type="number" value={newFood.p} onChange={e => setNewFood({ ...newFood, p: +e.target.value })} />
            <Input label="Glucides (g)" type="number" value={newFood.g} onChange={e => setNewFood({ ...newFood, g: +e.target.value })} />
            <Input label="Lipides (g)" type="number" value={newFood.l} onChange={e => setNewFood({ ...newFood, l: +e.target.value })} />
            <Input label="Fibres (g)" type="number" value={newFood.f} onChange={e => setNewFood({ ...newFood, f: +e.target.value })} />
          </div>
          <Input label="Avantages" value={newFood.avantages} onChange={e => setNewFood({ ...newFood, avantages: e.target.value })} placeholder="Ex: riche en protéines" />
          <Input label="Meilleur moment" value={newFood.moment} onChange={e => setNewFood({ ...newFood, moment: e.target.value })} placeholder="Ex: post-entraînement" />
          <Btn onClick={addCustomFood} className="w-full">Créer l'aliment</Btn>
        </div>
      </Modal>
    </div>
  )
}

// ─── TRAINING ───────────────────────────────────────────
function Training({ workouts, setWorkouts, allExercises, customExercises, setCustomExercises, programs, setPrograms, settings, setSettings, selectedDate, completedSessions, setCompletedSessions }) {
  const [tab, setTab] = useState('session')
  const [showExercises, setShowExercises] = useState(false)
  const [exSearch, setExSearch] = useState('')
  const [exCat, setExCat] = useState('Tous')
  const [showHistory, setShowHistory] = useState(null)
  const [showProgram, setShowProgram] = useState(false)
  const [newProgram, setNewProgram] = useState({ name: '', days: [{ name: 'Jour 1', exercises: [] }] })
  const [showAddEx, setShowAddEx] = useState(false)
  const [newEx, setNewEx] = useState({ name:'', type:'weight', cat:'Haltères/Barres', muscle:'', compound:false })
  const [expandedPhaseDay, setExpandedPhaseDay] = useState(null)
  const [checkedExercises, setCheckedExercises] = useState({})
  const autoLoadedRef = useRef({})

  const d = selectedDate || today()
  const todayW = workouts[d] || []
  const isSessionCompleted = !!completedSessions?.[d]

  // Reset checked exercises when date changes
  useEffect(() => { setCheckedExercises({}) }, [d])

  // ─── PROGRAMME 24 SEMAINES ──────────────────────────
  const programStart = settings.programStart || null
  const currentWeek = programStart ? Math.floor(daysBetween(programStart, d) / 7) + 1 : 0
  const currentPhaseIdx = currentWeek <= 6 ? 0 : currentWeek <= 12 ? 1 : currentWeek <= 18 ? 2 : currentWeek <= 24 ? 3 : 3
  const currentPhase = PROGRAM_PHASES[currentPhaseIdx]
  const weekInPhase = currentWeek - [0, 6, 12, 18][currentPhaseIdx]
  const isDeloadWeek = [4, 8, 12, 16, 20].includes(currentWeek)
  const programActive = !!programStart && currentWeek >= 1 && currentWeek <= 24

  // Determine today's program workout based on day of week
  const dayOfWeek = new Date(d + 'T12:00:00').getDay()
  const todayWorkoutIdx = programActive ? PHASE_DAY_MAP[currentPhaseIdx]?.[dayOfWeek] : undefined
  const todayProgramDay = todayWorkoutIdx !== undefined ? currentPhase?.workouts?.[todayWorkoutIdx] : null
  const isRestDay = programActive && todayWorkoutIdx === undefined

  const startProgram = () => {
    setSettings({ ...settings, programStart: d })
  }

  const loadProgramDay = (dayData) => {
    const newW = dayData.exercises.map(ex => ({
      name: ex.name,
      type: 'weight',
      prescribed: { sets: ex.sets, reps: ex.reps, rest: ex.rest, notes: ex.notes },
      sets: Array(parseInt(ex.sets) || 3).fill(null).map(() => ({
        weight: 0,
        reps: parseInt(ex.reps) || 10,
        rpe: 7
      }))
    }))
    setWorkouts({ ...workouts, [d]: [...(workouts[d] || []), ...newW] })
  }

  // Auto-load program exercises for the day
  useEffect(() => {
    if (programActive && todayProgramDay && !workouts[d]?.length && !isSessionCompleted && !autoLoadedRef.current[d]) {
      autoLoadedRef.current[d] = true
      loadProgramDay(todayProgramDay)
    }
  }, [d, programActive, todayProgramDay, isSessionCompleted])

  const toggleExerciseCheck = (idx) => {
    setCheckedExercises(prev => ({ ...prev, [idx]: !prev[idx] }))
  }

  const finishSession = () => {
    setCompletedSessions({ ...completedSessions, [d]: true })
  }

  const cancelSession = () => {
    const copy = { ...completedSessions }
    delete copy[d]
    setCompletedSessions(copy)
    setCheckedExercises({})
  }

  const allChecked = todayW.length > 0 && todayW.every((_, i) => checkedExercises[i])

  const cats = ['Tous', ...new Set(allExercises.map(e => e.cat))]
  const filteredEx = useMemo(() => {
    let list = allExercises
    if (exCat !== 'Tous') list = list.filter(e => e.cat === exCat)
    if (exSearch.trim()) return fuzzySearch(list, exSearch, 'name', 30)
    return list
  }, [allExercises, exCat, exSearch])

  const getLastPerformance = useCallback((exName) => {
    const dates = Object.keys(workouts).sort().reverse()
    for (const dt of dates) {
      if (dt === d) continue
      const ex = workouts[dt]?.find(e => e.name === exName)
      if (ex && ex.sets?.length > 0) return { date: dt, ...ex }
    }
    return null
  }, [workouts, d])

  const getSuggestion = useCallback((exercise) => {
    const last = getLastPerformance(exercise.name)
    if (!last || !last.sets?.length) return null
    const avgRpe = last.sets.reduce((s, set) => s + (set.rpe || 7), 0) / last.sets.length
    const exDef = allExercises.find(e => e.name === exercise.name) || exercise

    if (exDef.type === 'bodyweight') {
      if (avgRpe >= 10) return { text: 'Même reps', reps: last.sets[0]?.reps || 10 }
      return { text: `+${avgRpe < 7 ? 2 : 1} reps/série`, reps: (last.sets[0]?.reps || 10) + (avgRpe < 7 ? 2 : 1) }
    }

    if (avgRpe >= 10) return { text: 'Même poids', weight: last.sets[0]?.weight || 0 }
    const inc = exDef.compound ? 2.5 : 2
    return { text: `+${inc}kg`, weight: (last.sets[0]?.weight || 0) + inc }
  }, [getLastPerformance, allExercises])

  const addExToSession = (ex) => {
    const newExEntry = { name: ex.name, type: ex.type, sets: [{ weight: 0, reps: 10, rpe: 7 }] }
    setWorkouts({ ...workouts, [d]: [...todayW, newExEntry] })
    setShowExercises(false)
  }

  const updateSet = (exIdx, setIdx, field, value) => {
    const updated = [...todayW]
    updated[exIdx] = { ...updated[exIdx], sets: updated[exIdx].sets.map((s, i) => i === setIdx ? { ...s, [field]: Number(value) } : s) }
    setWorkouts({ ...workouts, [d]: updated })
  }

  const addSet = (exIdx) => {
    const updated = [...todayW]
    const lastSet = updated[exIdx].sets[updated[exIdx].sets.length - 1] || { weight: 0, reps: 10, rpe: 7 }
    updated[exIdx] = { ...updated[exIdx], sets: [...updated[exIdx].sets, { ...lastSet }] }
    setWorkouts({ ...workouts, [d]: updated })
  }

  const removeSet = (exIdx, setIdx) => {
    const updated = [...todayW]
    updated[exIdx] = { ...updated[exIdx], sets: updated[exIdx].sets.filter((_, i) => i !== setIdx) }
    setWorkouts({ ...workouts, [d]: updated })
  }

  const removeExercise = (exIdx) => {
    setWorkouts({ ...workouts, [d]: todayW.filter((_, i) => i !== exIdx) })
  }

  const getExHistory = useCallback((exName) => {
    return Object.entries(workouts)
      .filter(([, exs]) => exs.some(e => e.name === exName))
      .map(([date, exs]) => ({ date, ...(exs.find(e => e.name === exName)) }))
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [workouts])

  const loadProgram = (prog, dayIdx) => {
    const day = prog.days[dayIdx]
    if (!day) return
    const newW = day.exercises.map(ex => ({
      name: ex.name, type: allExercises.find(e => e.name === ex.name)?.type || 'weight',
      sets: [{ weight: 0, reps: 10, rpe: 7 }]
    }))
    setWorkouts({ ...workouts, [d]: [...todayW, ...newW] })
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-2xl font-bold tracking-tight" style={{color:'var(--text)'}}>Training</h2>
        <div className="flex gap-2">
          <Btn small variant="secondary" onClick={() => setShowAddEx(true)}>
            <Edit3 size={14} className="inline mr-1" />Créer
          </Btn>
          <Btn small onClick={() => setShowExercises(true)}>
            <Plus size={14} className="inline mr-1" />Exercice
          </Btn>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1 rounded-2xl" style={{background:'rgba(255,255,255,0.04)'}}>
        {['session', 'programmes'].map(t => (
          <button key={t} onClick={() => setTab(t)}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all"
            style={tab === t
              ? { background:'var(--accent)', color:'#000' }
              : { color:'var(--text-2)' }}>
            {t === 'session' ? "Séance du jour" : "Programmes"}
          </button>
        ))}
      </div>

      {tab === 'session' ? (
        <>
          {/* ─── PROGRAMME NON DÉMARRÉ ─── */}
          {!programActive ? (
            <Card style={{border:'1px solid rgba(0,200,255,0.2)'}}>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center"
                  style={{background:'linear-gradient(135deg, var(--accent), var(--blue))'}}>
                  <Zap size={24} color="#fff" />
                </div>
                <div>
                  <h4 className="font-bold text-base" style={{color:'var(--text)'}}>Programme 24 Semaines</h4>
                  <p className="text-xs" style={{color:'var(--text-2)'}}>4 phases progressives pour ta transformation</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-4">
                {PROGRAM_PHASES.map((p, i) => (
                  <div key={i} className="rounded-xl p-3" style={{background:'rgba(255,255,255,0.03)', border:`1px solid ${p.color}20`}}>
                    <div className="text-[10px] uppercase tracking-wider font-bold" style={{color:p.color}}>{p.title}</div>
                    <div className="text-[10px] mt-0.5" style={{color:'var(--text-3)'}}>{p.weeks}</div>
                    <div className="text-[10px] mt-0.5" style={{color:'var(--text-2)'}}>{p.split}</div>
                  </div>
                ))}
              </div>
              <button onClick={startProgram}
                className="w-full py-4 rounded-2xl font-bold text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                style={{background:'linear-gradient(135deg, var(--accent), var(--blue))', color:'#000', boxShadow:'0 0 30px rgba(0,200,255,0.3)'}}>
                <Play size={18} />Démarrer le programme
              </button>
            </Card>
          ) : (
            <>
              {/* ─── PROGRAMME ACTIF : HEADER ─── */}
              <Card style={{border:`1px solid ${currentPhase.color}25`}}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{background:currentPhase.color + '22'}}>
                      <span className="font-black text-sm" style={{color:currentPhase.color}}>P{currentPhaseIdx + 1}</span>
                    </div>
                    <div>
                      <h4 className="font-bold text-xs uppercase tracking-wide" style={{color:currentPhase.color}}>{currentPhase.title}</h4>
                      <p className="text-[10px]" style={{color:'var(--text-2)'}}>
                        Semaine {currentWeek}/24 — S{weekInPhase} de la phase
                        {isDeloadWeek && <span className="ml-1 px-1.5 py-0.5 rounded font-bold" style={{background:'rgba(255,160,64,0.15)', color:'var(--orange)', fontSize:9}}>DELOAD</span>}
                      </p>
                    </div>
                  </div>
                  {isSessionCompleted && (
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{background:'rgba(0,230,118,0.12)'}}>
                      <CheckCircle2 size={20} style={{color:'var(--green)'}} />
                    </div>
                  )}
                </div>
                <div className="mt-2"><ProgressBar value={currentWeek} max={24} color={currentPhase.color} height={4} /></div>
              </Card>

              {/* ─── JOUR DE REPOS ─── */}
              {isRestDay && (
                <Card className="text-center py-8">
                  <div className="w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center"
                    style={{background:'rgba(179,136,255,0.1)'}}>
                    <Moon size={28} style={{color:'var(--purple)'}} />
                  </div>
                  <h3 className="text-lg font-bold mb-1" style={{color:'var(--text)'}}>Jour de repos</h3>
                  <p className="text-sm" style={{color:'var(--text-2)'}}>Récupère bien, c'est aussi là que le muscle se construit</p>
                  <div className="flex justify-center gap-3 mt-4">
                    {PHASE_DAY_NAMES[currentPhaseIdx]?.map((name, i) => (
                      <span key={i} className="text-[10px] px-2 py-1 rounded-lg" style={{background:'rgba(255,255,255,0.04)', color:'var(--text-3)'}}>{name}</span>
                    ))}
                  </div>
                  <p className="text-[10px] mt-3" style={{color:'var(--text-3)'}}>Prochains jours d'entraînement</p>
                </Card>
              )}

              {/* ─── SÉANCE TERMINÉE ─── */}
              {isSessionCompleted && todayW.length > 0 && (
                <div className="rounded-2xl p-4"
                  style={{background:'rgba(0,230,118,0.08)', border:'1px solid rgba(0,230,118,0.2)'}}>
                  <div className="flex items-center gap-3">
                    <CheckCircle2 size={22} style={{color:'var(--green)'}} />
                    <div className="flex-1">
                      <p className="font-bold text-sm" style={{color:'var(--green)'}}>Séance terminée !</p>
                      <p className="text-xs" style={{color:'var(--text-2)'}}>{todayW.length} exercices complétés — {todayProgramDay?.day || 'Séance libre'}</p>
                    </div>
                  </div>
                  <button onClick={cancelSession}
                    className="mt-3 w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                    style={{background:'rgba(255,77,109,0.1)', color:'var(--red)', border:'1px solid rgba(255,77,109,0.15)'}}>
                    <RotateCcw size={14} />Refaire la séance
                  </button>
                </div>
              )}

              {/* ─── TITRE SÉANCE DU JOUR ─── */}
              {!isRestDay && todayProgramDay && !isSessionCompleted && (
                <div className="flex items-center gap-2 px-1">
                  <Dumbbell size={16} style={{color:currentPhase.color}} />
                  <h3 className="font-bold text-sm" style={{color:'var(--text)'}}>{todayProgramDay.day}</h3>
                </div>
              )}
            </>
          )}

          {/* ─── LISTE DES EXERCICES (CHECKLIST) ─── */}
          {todayW.length === 0 && !isRestDay && programActive ? (
            <Card className="text-center py-8">
              <div className="w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center"
                style={{background:'rgba(255,255,255,0.04)'}}>
                <Dumbbell size={28} style={{color:'var(--text-3)'}} />
              </div>
              <p className="text-sm font-medium" style={{color:'var(--text-2)'}}>Chargement de la séance...</p>
            </Card>
          ) : todayW.length === 0 && !programActive ? (
            <Card className="text-center py-12">
              <div className="w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center"
                style={{background:'rgba(255,255,255,0.04)'}}>
                <Dumbbell size={28} style={{color:'var(--text-3)'}} />
              </div>
              <p className="text-sm font-medium" style={{color:'var(--text-2)'}}>Aucun exercice ajouté</p>
              <p className="text-xs mt-1" style={{color:'var(--text-3)'}}>Démarre le programme ou ajoute un exercice libre</p>
              <button onClick={() => setShowExercises(true)} className="mt-4 px-6 py-3 rounded-2xl font-bold text-sm transition-all active:scale-95"
                style={{background:'var(--accent)', color:'#000'}}>
                <Plus size={14} className="inline mr-1" />Ajouter un exercice
              </button>
            </Card>
          ) : todayW.length > 0 && (
            <div className="space-y-3">
              {todayW.map((ex, exIdx) => {
                const suggestion = getSuggestion(ex)
                const exDef = allExercises.find(e => e.name === ex.name) || ex
                const isChecked = checkedExercises[exIdx] || isSessionCompleted
                return (
                  <Card key={exIdx} style={{
                    opacity: isChecked && !isSessionCompleted ? 0.65 : 1,
                    borderLeft: isChecked ? '3px solid var(--green)' : '3px solid transparent',
                    transition: 'all 0.2s'
                  }}>
                    <div className="flex items-start gap-3">
                      {/* Checkbox */}
                      <button onClick={() => !isSessionCompleted && toggleExerciseCheck(exIdx)}
                        className="mt-1 w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all"
                        style={{
                          background: isChecked ? 'rgba(0,230,118,0.2)' : 'rgba(255,255,255,0.05)',
                          border: isChecked ? '2px solid var(--green)' : '2px solid rgba(255,255,255,0.1)'
                        }}>
                        {isChecked ? <CheckCircle2 size={16} style={{color:'var(--green)'}} /> : <Circle size={16} style={{color:'var(--text-3)'}} />}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-2">
                          <div className="min-w-0">
                            <h4 className="font-bold text-sm truncate" style={{color:'var(--text)'}}>{ex.name}</h4>
                            {exDef.muscle && <span style={{fontSize:11, color:'var(--text-2)'}}>{exDef.muscle}</span>}
                          </div>
                          <div className="flex gap-1.5 shrink-0 ml-2">
                            <button onClick={() => setShowHistory(ex.name)}
                              className="w-8 h-8 rounded-lg flex items-center justify-center"
                              style={{background:'rgba(91,141,238,0.1)', color:'var(--blue)'}}>
                              <BarChart3 size={14} />
                            </button>
                            {!isSessionCompleted && (
                              <button onClick={() => removeExercise(exIdx)}
                                className="w-8 h-8 rounded-lg flex items-center justify-center"
                                style={{background:'rgba(255,77,109,0.08)', color:'var(--red)'}}>
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Prescribed info */}
                        {ex.prescribed && (
                          <div className="rounded-xl p-2.5 mb-3" style={{background:`${currentPhase?.color || 'var(--accent)'}11`, border:`1px solid ${currentPhase?.color || 'var(--accent)'}20`}}>
                            <div className="flex items-center gap-2 mb-0.5">
                              <BookOpen size={11} style={{color:currentPhase?.color || 'var(--accent)'}} />
                              <span className="text-[10px] font-bold uppercase tracking-wider" style={{color:currentPhase?.color || 'var(--accent)'}}>
                                {ex.prescribed.sets} × {ex.prescribed.reps} — Repos {ex.prescribed.rest}
                              </span>
                            </div>
                            {ex.prescribed.notes && <p className="text-[10px] leading-relaxed" style={{color:'var(--text-2)'}}>{ex.prescribed.notes}</p>}
                          </div>
                        )}

                        {/* Suggestion */}
                        {suggestion && (
                          <div className="rounded-lg p-2 mb-3 flex items-center gap-2"
                            style={{background:'rgba(0,230,118,0.06)', border:'1px solid rgba(0,230,118,0.15)'}}>
                            <Target size={12} style={{color:'var(--green)'}} />
                            <span style={{fontSize:11, color:'var(--green)'}}>
                              {suggestion.weight !== undefined ? `${suggestion.weight}kg` : `${suggestion.reps} reps`} ({suggestion.text})
                            </span>
                          </div>
                        )}

                        {/* Set inputs — simplified */}
                        {!isSessionCompleted ? (
                          <div className="space-y-2">
                            {ex.sets?.map((set, setIdx) => (
                              <div key={setIdx} className="rounded-xl p-3 flex items-center gap-3"
                                style={{background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.05)'}}>
                                <span className="text-xs font-black w-6 text-center shrink-0" style={{color:'var(--accent)'}}>S{setIdx + 1}</span>
                                {exDef.type !== 'bodyweight' && (
                                  <div className="flex-1 min-w-0">
                                    <label className="text-[9px] uppercase tracking-wider font-bold block mb-0.5" style={{color:'var(--text-3)'}}>Poids</label>
                                    <div className="flex items-center gap-1">
                                      <input type="number" value={set.weight || 0} onChange={e => updateSet(exIdx, setIdx, 'weight', e.target.value)}
                                        className="w-full rounded-lg text-center py-1.5 text-sm font-bold"
                                        style={{background:'var(--surface-2)', border:'1px solid rgba(255,255,255,0.07)', color:'var(--text)', outline:'none'}} />
                                      <span className="text-[10px] shrink-0" style={{color:'var(--text-3)'}}>kg</span>
                                    </div>
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <label className="text-[9px] uppercase tracking-wider font-bold block mb-0.5" style={{color:'var(--text-3)'}}>Reps</label>
                                  <input type="number" value={set.reps || 0} onChange={e => updateSet(exIdx, setIdx, 'reps', e.target.value)}
                                    className="w-full rounded-lg text-center py-1.5 text-sm font-bold"
                                    style={{background:'var(--surface-2)', border:'1px solid rgba(255,255,255,0.07)', color:'var(--text)', outline:'none'}} />
                                </div>
                                <button onClick={() => removeSet(exIdx, setIdx)}
                                  className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-all active:scale-90"
                                  style={{background:'rgba(255,77,109,0.08)', color:'var(--red)'}}>
                                  <X size={12} />
                                </button>
                              </div>
                            ))}
                            <button onClick={() => addSet(exIdx)}
                              className="w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                              style={{background:'rgba(0,200,255,0.06)', color:'var(--accent)', border:'1px dashed rgba(0,200,255,0.15)'}}>
                              <Plus size={14} />Ajouter une série
                            </button>
                          </div>
                        ) : (
                          /* Read-only summary when completed */
                          <div className="flex flex-wrap gap-2 mt-1">
                            {ex.sets?.map((s, si) => (
                              <div key={si} className="text-center px-3 py-1.5 rounded-xl"
                                style={{background:'rgba(0,230,118,0.08)', border:'1px solid rgba(0,230,118,0.12)'}}>
                                <span className="text-xs font-bold" style={{color:'var(--text)'}}>
                                  {s.weight ? `${s.weight}kg` : ''}{s.weight && s.reps ? ' × ' : ''}{s.reps} reps
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                )
              })}

              {/* Bouton terminer la séance */}
              {!isSessionCompleted && todayW.length > 0 && (
                <button onClick={finishSession}
                  className="w-full py-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                  style={{
                    background: allChecked ? 'linear-gradient(135deg, var(--green), #00b060)' : 'rgba(0,230,118,0.15)',
                    color: allChecked ? '#000' : 'var(--green)',
                    border: allChecked ? 'none' : '1px solid rgba(0,230,118,0.2)',
                    boxShadow: allChecked ? '0 0 25px rgba(0,230,118,0.3)' : 'none'
                  }}>
                  <CheckCircle2 size={18} />
                  Terminer la séance
                </button>
              )}

              {/* Ajouter exercice libre */}
              {!isSessionCompleted && (
                <button onClick={() => setShowExercises(true)}
                  className="w-full py-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                  style={{background:'rgba(255,255,255,0.04)', color:'var(--text-2)', border:'1px solid rgba(255,255,255,0.06)'}}>
                  <Plus size={14} />Ajouter un exercice libre
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-3">
          <Btn onClick={() => setShowProgram(true)} className="w-full" variant="secondary">
            <Plus size={14} className="inline mr-1" />Nouveau programme
          </Btn>
          {programs.map((prog, pi) => (
            <Card key={pi}>
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-bold" style={{color:'var(--text)'}}>{prog.name}</h4>
                <button onClick={() => setPrograms(programs.filter((_, i) => i !== pi))}
                  className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{background:'rgba(255,77,109,0.1)', color:'var(--red)'}}>
                  <Trash2 size={14} />
                </button>
              </div>
              {prog.days.map((day, di) => (
                <div key={di} className="mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wide" style={{color:'var(--text-2)'}}>{day.name}</span>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {day.exercises.map((ex, ei) => (
                      <span key={ei} className="text-xs px-2.5 py-1 rounded-lg" style={{background:'rgba(255,255,255,0.05)', color:'var(--text)'}}>{ex.name}</span>
                    ))}
                  </div>
                </div>
              ))}
            </Card>
          ))}
        </div>
      )}

      {/* Exercise picker */}
      <Modal open={showExercises} onClose={() => setShowExercises(false)} title="Ajouter un exercice">
        <div className="space-y-3">
          <div className="relative">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2" style={{color:'var(--text-3)'}} />
            <input value={exSearch} onChange={e => setExSearch(e.target.value)} placeholder="Rechercher un exercice..."
              className="w-full rounded-xl pl-10 pr-4 py-3 text-sm"
              style={{background:'var(--surface-2)', border:'1px solid rgba(255,255,255,0.08)', color:'var(--text)', outline:'none'}}
              autoFocus />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {cats.map(c => (
              <button key={c} onClick={() => setExCat(c)}
                className="px-3 py-1.5 rounded-xl text-xs whitespace-nowrap font-semibold transition-all"
                style={exCat === c
                  ? { background:'var(--accent)', color:'#000' }
                  : { background:'rgba(255,255,255,0.05)', color:'var(--text-2)' }}>
                {c}
              </button>
            ))}
          </div>
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {filteredEx.map((ex, i) => (
              <button key={i} onClick={() => addExToSession(ex)}
                className="w-full text-left flex items-center justify-between rounded-xl px-3 py-3 transition-all active:scale-[0.98]"
                style={{background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.04)'}}>
                <div>
                  <div className="text-sm font-medium" style={{color:'var(--text)'}}>{ex.name}</div>
                  <div style={{fontSize:11, color:'var(--text-2)'}}>{ex.muscle} — {ex.type === 'bodyweight' ? 'Poids du corps' : 'Poids'}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Exercise history */}
      <Modal open={!!showHistory} onClose={() => setShowHistory(null)} title={`Historique — ${showHistory}`}>
        {showHistory && (() => {
          const hist = getExHistory(showHistory)
          if (hist.length === 0) return <p className="text-sm text-center py-4" style={{color:'var(--text-3)'}}>Aucun historique</p>
          const maxW = Math.max(...hist.flatMap(h => h.sets?.map(s => s.weight || 0) || [0]))
          return (
            <div className="space-y-3">
              <div className="h-28 flex items-end gap-1">
                {hist.slice(-14).map((h, i) => {
                  const best = Math.max(...(h.sets?.map(s => s.weight || s.reps || 0) || [0]))
                  const pct = maxW > 0 ? (best / maxW) * 100 : 50
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1">
                      <span style={{fontSize:8, color:'var(--text-2)'}}>{best}</span>
                      <div className="w-full rounded-t transition-all"
                        style={{ height: `${Math.max(pct, 10)}%`, background:'rgba(91,141,238,0.5)', boxShadow:'0 0 6px rgba(91,141,238,0.4)' }} />
                      <span style={{fontSize:8, color:'var(--text-3)'}}>{fmt(h.date)}</span>
                    </div>
                  )
                })}
              </div>
              {[...hist].reverse().slice(0, 5).map((h, i) => (
                <div key={i} className="rounded-xl p-3" style={{background:'rgba(255,255,255,0.03)'}}>
                  <span style={{fontSize:11, color:'var(--text-2)'}}>{fmtFull(h.date)}</span>
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {h.sets?.map((s, si) => (
                      <span key={si} className="text-xs px-2 py-0.5 rounded-lg"
                        style={{background:'rgba(255,255,255,0.05)', color:'var(--text)'}}>
                        {s.weight ? `${s.weight}kg` : ''} x{s.reps} <span style={{color:'var(--text-3)'}}>RPE{s.rpe}</span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )
        })()}
      </Modal>

      {/* Create program */}
      <Modal open={showProgram} onClose={() => setShowProgram(false)} title="Nouveau programme">
        <div className="space-y-3">
          <Input label="Nom du programme" value={newProgram.name} onChange={e => setNewProgram({ ...newProgram, name: e.target.value })} placeholder="Ex: Push/Pull/Legs" />
          {newProgram.days.map((day, di) => (
            <Card key={di}>
              <Input label={`Jour ${di + 1}`} value={day.name} onChange={e => {
                const days = [...newProgram.days]; days[di] = { ...days[di], name: e.target.value }; setNewProgram({ ...newProgram, days })
              }} />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {day.exercises.map((ex, ei) => (
                  <span key={ei} className="text-xs px-2.5 py-1 rounded-lg flex items-center gap-1"
                    style={{background:'rgba(255,255,255,0.06)', color:'var(--text)'}}>
                    {ex.name}
                    <button onClick={() => {
                      const days = [...newProgram.days]; days[di] = { ...days[di], exercises: days[di].exercises.filter((_, i) => i !== ei) }; setNewProgram({ ...newProgram, days })
                    }} style={{color:'var(--text-3)'}}><X size={10} /></button>
                  </span>
                ))}
              </div>
              <select onChange={e => {
                if (!e.target.value) return
                const foundEx = allExercises.find(ex => ex.name === e.target.value)
                if (foundEx) {
                  const days = [...newProgram.days]; days[di] = { ...days[di], exercises: [...days[di].exercises, { name: foundEx.name }] }; setNewProgram({ ...newProgram, days })
                }
                e.target.value = ''
              }} className="mt-2 w-full rounded-xl px-3 py-2.5 text-sm"
                style={{background:'var(--surface-2)', border:'1px solid rgba(255,255,255,0.08)', color:'var(--text)'}}>
                <option value="">+ Ajouter un exercice</option>
                {allExercises.map((ex, i) => <option key={i} value={ex.name}>{ex.name}</option>)}
              </select>
            </Card>
          ))}
          <Btn variant="secondary" onClick={() => setNewProgram({ ...newProgram, days: [...newProgram.days, { name: `Jour ${newProgram.days.length + 1}`, exercises: [] }] })} className="w-full">
            <Plus size={14} className="inline mr-1" />Ajouter un jour
          </Btn>
          <Btn onClick={() => {
            if (newProgram.name.trim()) {
              setPrograms([...programs, newProgram])
              setNewProgram({ name: '', days: [{ name: 'Jour 1', exercises: [] }] })
              setShowProgram(false)
            }
          }} className="w-full">Sauvegarder</Btn>
        </div>
      </Modal>

      {/* Create custom exercise */}
      <Modal open={showAddEx} onClose={() => setShowAddEx(false)} title="Créer un exercice">
        <div className="space-y-3">
          <Input label="Nom" value={newEx.name} onChange={e => setNewEx({ ...newEx, name: e.target.value })} />
          <Input label="Muscle" value={newEx.muscle} onChange={e => setNewEx({ ...newEx, muscle: e.target.value })} placeholder="Ex: Pectoraux" />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block mb-1.5 uppercase tracking-wider font-semibold" style={{fontSize:10, color:'var(--text-2)'}}>Type</label>
              <select value={newEx.type} onChange={e => setNewEx({ ...newEx, type: e.target.value })}
                className="w-full rounded-xl px-3 py-3 text-sm"
                style={{background:'var(--surface-2)', border:'1px solid rgba(255,255,255,0.08)', color:'var(--text)'}}>
                <option value="weight">Poids</option>
                <option value="bodyweight">Poids du corps</option>
              </select>
            </div>
            <div>
              <label className="block mb-1.5 uppercase tracking-wider font-semibold" style={{fontSize:10, color:'var(--text-2)'}}>Catégorie</label>
              <select value={newEx.cat} onChange={e => setNewEx({ ...newEx, cat: e.target.value })}
                className="w-full rounded-xl px-3 py-3 text-sm"
                style={{background:'var(--surface-2)', border:'1px solid rgba(255,255,255,0.08)', color:'var(--text)'}}>
                <option>Haltères/Barres</option><option>Poids du corps</option><option>Machines</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-3 text-sm p-3 rounded-xl cursor-pointer"
            style={{background:'rgba(255,255,255,0.03)', color:'var(--text)'}}>
            <input type="checkbox" checked={newEx.compound} onChange={e => setNewEx({ ...newEx, compound: e.target.checked })} />
            Exercice composé (polyarticulaire)
          </label>
          <Btn onClick={() => {
            if (newEx.name.trim()) {
              setCustomExercises([...customExercises, newEx])
              setNewEx({ name:'', type:'weight', cat:'Haltères/Barres', muscle:'', compound:false })
              setShowAddEx(false)
            }
          }} className="w-full">Créer</Btn>
        </div>
      </Modal>
    </div>
  )
}

// ─── MON PROGRAMME ──────────────────────────────────────
function MyProgram() {
  const [activePhase, setActivePhase] = useState(0)
  const [activeWorkout, setActiveWorkout] = useState(0)
  const [view, setView] = useState('analyse') // analyse | programme | nutrition

  const phase = PROGRAM_PHASES[activePhase]

  return (
    <div className="space-y-4">
      <div className="pt-1">
        <div className="uppercase tracking-widest font-semibold mb-1" style={{fontSize:10, color:'var(--text-3)'}}>Programme personnalisé</div>
        <h2 className="text-2xl font-extrabold tracking-tight" style={{color:'var(--text)'}}>TRANSFORMATION 6 MOIS</h2>
        <p className="text-xs mt-1" style={{color:'var(--text-2)'}}>Poids du corps + Haltères + Barre 60kg</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1 rounded-2xl" style={{background:'rgba(255,255,255,0.04)'}}>
        {[
          { id:'analyse', label:'Analyse' },
          { id:'programme', label:'Programme' },
          { id:'nutrition', label:'Nutrition' },
        ].map(t => (
          <button key={t.id} onClick={() => setView(t.id)}
            className="flex-1 py-2.5 rounded-xl text-xs font-semibold transition-all"
            style={view === t.id
              ? { background:'var(--accent)', color:'#000' }
              : { color:'var(--text-2)' }}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ANALYSE */}
      {view === 'analyse' && (
        <div className="space-y-3">
          <Card style={{borderColor:'rgba(255,77,109,0.2)', background:'rgba(255,77,109,0.04)'}}>
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle size={14} style={{color:'var(--red)'}} />
              <h3 className="text-xs font-bold uppercase tracking-wider" style={{color:'var(--red)'}}>Points faibles à corriger</h3>
            </div>
            <div className="space-y-3">
              {PROGRAM_ANALYSIS.weaknesses.map((w, i) => (
                <div key={i} className="flex gap-3 items-start">
                  <div className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                    style={{background: w.priority ? 'var(--red)' : 'var(--orange)'}} />
                  <div>
                    <div className="text-sm font-semibold"
                      style={{color: w.priority ? '#ff8fa3' : '#ffcc80'}}>
                      {w.area}
                      {w.priority && <span className="ml-2 text-[9px] px-1.5 py-0.5 rounded" style={{background:'rgba(255,77,109,0.2)', color:'var(--red)'}}>PRIORITÉ</span>}
                    </div>
                    <div className="text-xs mt-0.5 leading-relaxed" style={{color:'var(--text-2)'}}>{w.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card style={{borderColor:'rgba(0,230,118,0.2)', background:'rgba(0,230,118,0.04)'}}>
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle size={14} style={{color:'var(--green)'}} />
              <h3 className="text-xs font-bold uppercase tracking-wider" style={{color:'var(--green)'}}>Points forts</h3>
            </div>
            <div className="space-y-3">
              {PROGRAM_ANALYSIS.strengths.map((s, i) => (
                <div key={i} className="flex gap-3 items-start">
                  <div className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0" style={{background:'var(--green)'}} />
                  <div>
                    <div className="text-sm font-semibold" style={{color:'#a5f3c0'}}>{s.area}</div>
                    <div className="text-xs mt-0.5 leading-relaxed" style={{color:'var(--text-2)'}}>{s.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card style={{borderColor:'rgba(91,141,238,0.2)', background:'rgba(91,141,238,0.04)'}}>
            <div className="flex items-center gap-2 mb-3">
              <Target size={14} style={{color:'var(--blue)'}} />
              <h3 className="text-xs font-bold" style={{color:'var(--blue)'}}>Stratégie sur 6 mois</h3>
            </div>
            <div className="text-xs leading-relaxed space-y-2" style={{color:'var(--text-2)'}}>
              <p><strong style={{color:'#93bbff'}}>Périodisation ondulante</strong> : on change de split, d'exercices et de techniques toutes les 6 semaines.</p>
              <p>Les <strong style={{color:'#93bbff'}}>pecs, dos et épaules</strong> sont frappés avec un volume plus élevé car ce sont tes points faibles.</p>
              <p>Chaque phase amène de <strong style={{color:'#93bbff'}}>nouveaux exercices</strong> pour éviter la stagnation.</p>
              <p><strong style={{color:'#ffcc80'}}>Deload :</strong> {PROGRAM_DELOAD}</p>
            </div>
          </Card>

          <button onClick={() => setView('programme')}
            className="w-full py-3.5 rounded-2xl font-bold text-base transition-all active:scale-[0.98]"
            style={{background:'var(--accent)', color:'#000'}}>
            Voir le programme complet →
          </button>
        </div>
      )}

      {/* NUTRITION */}
      {view === 'nutrition' && (
        <div className="space-y-3">
          <Card style={{borderColor:'rgba(0,230,118,0.2)', background:'rgba(0,230,118,0.06)'}}>
            <div className="text-xl font-extrabold" style={{color:'var(--green)'}}>{PROGRAM_NUTRITION.calories}</div>
            <div className="text-xs mt-1" style={{color:'rgba(0,230,118,0.6)'}}>{PROGRAM_NUTRITION.target}</div>
          </Card>

          <div className="grid grid-cols-3 gap-2">
            {PROGRAM_NUTRITION.macros.map((m, i) => (
              <Card key={i} className="!p-3 text-center">
                <div className="uppercase tracking-wider" style={{fontSize:9, color:'var(--text-3)'}}>{m.name}</div>
                <div className="text-sm font-extrabold mt-1" style={{color:'var(--text)'}}>{m.amount}</div>
                <div className="mt-1 leading-snug" style={{fontSize:10, color:'var(--text-2)'}}>{m.detail}</div>
              </Card>
            ))}
          </div>

          <Card style={{borderColor:'rgba(255,160,64,0.2)', background:'rgba(255,160,64,0.04)'}}>
            <div className="flex items-center gap-2 mb-3">
              <Clock size={14} style={{color:'var(--orange)'}} />
              <h3 className="text-xs font-bold" style={{color:'var(--orange)'}}>Timing nutritionnel</h3>
            </div>
            <div className="space-y-2">
              {PROGRAM_NUTRITION.timing.map((t, i) => (
                <div key={i} className="text-xs leading-relaxed pl-3"
                  style={{color:'var(--text-2)', borderLeft:'2px solid rgba(255,160,64,0.3)'}}>
                  {t}
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h3 className="text-xs font-bold mb-3" style={{color:'var(--text)'}}>Règles essentielles</h3>
            <div className="text-xs leading-relaxed space-y-1.5" style={{color:'var(--text-2)'}}>
              <p>• <strong style={{color:'var(--text)'}}>Protéines à chaque repas</strong> — minimum 30g par prise</p>
              <p>• <strong style={{color:'var(--text)'}}>Pesée hebdo le matin à jeun</strong> — objectif +0.5kg/semaine max</p>
              <p>• <strong style={{color:'var(--text)'}}>Hydratation</strong> — minimum 2.5L d'eau/jour</p>
              <p>• <strong style={{color:'var(--text)'}}>Sommeil</strong> — 7-8h minimum</p>
              <p>• <strong style={{color:'var(--text)'}}>Créatine</strong> — 5g/jour tous les jours</p>
            </div>
          </Card>
        </div>
      )}

      {/* PROGRAMME */}
      {view === 'programme' && (
        <div className="space-y-3">
          {/* Phase selector */}
          <div className="grid grid-cols-4 gap-1.5">
            {PROGRAM_PHASES.map((p, i) => (
              <button key={i} onClick={() => { setActivePhase(i); setActiveWorkout(0) }}
                className="py-2.5 px-1 rounded-xl text-center transition-all"
                style={activePhase === i
                  ? { borderColor: p.color + '40', border: `1px solid ${p.color}40`, background: p.color + '18', color: p.color }
                  : { border: '1px solid rgba(255,255,255,0.05)', color: 'var(--text-3)' }}>
                <div className="text-xs font-bold">Phase {p.id}</div>
                <div className="opacity-70 mt-0.5" style={{fontSize:9}}>{p.weeks.split('–')[0]}…</div>
              </button>
            ))}
          </div>

          {/* Phase info */}
          <Card style={{ borderColor: phase.color + '25', background: phase.color + '08' }}>
            <div className="uppercase tracking-widest font-bold mb-1" style={{fontSize:10, color: phase.color}}>{phase.weeks}</div>
            <h3 className="text-lg font-extrabold mb-1" style={{color:'var(--text)'}}>{phase.title}</h3>
            <p className="text-xs leading-relaxed mb-2" style={{color:'var(--text-2)'}}>{phase.goal}</p>
            <div className="text-xs mb-1" style={{color:'var(--text)'}}><strong>Split :</strong> {phase.split}</div>
            <div className="text-xs mb-2" style={{color:'var(--text-2)'}}>{phase.splitDetail}</div>
            <div className="text-xs leading-relaxed rounded-xl p-3" style={{background:'rgba(0,0,0,0.25)', color:'var(--text-2)'}}>
              <Zap size={12} className="inline mr-1" style={{color:'var(--orange)'}} />
              {phase.explanation}
            </div>
          </Card>

          {/* Workout tabs */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {phase.workouts.map((w, i) => (
              <button key={i} onClick={() => setActiveWorkout(i)}
                className="px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all shrink-0"
                style={activeWorkout === i
                  ? { border: `1px solid ${phase.color}50`, background: phase.color + '20', color: phase.color }
                  : { border: '1px solid transparent', color: 'var(--text-3)' }}>
                {w.day.split('—')[0].trim()}
              </button>
            ))}
          </div>

          {/* Exercises */}
          <Card className="!p-0 overflow-hidden">
            <div className="px-4 py-3" style={{borderBottom:'1px solid var(--border)', background:'rgba(255,255,255,0.02)'}}>
              <h4 className="text-sm font-bold" style={{color:'var(--text)'}}>{phase.workouts[activeWorkout].day}</h4>
            </div>
            {phase.workouts[activeWorkout].exercises.map((ex, i) => (
              <div key={i} className="px-4 py-3"
                style={i < phase.workouts[activeWorkout].exercises.length - 1 ? {borderBottom:'1px solid rgba(255,255,255,0.04)'} : {}}>
                <div className="flex justify-between items-start gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                        style={{ color: phase.color, background: phase.color + '18' }}>{i + 1}</span>
                      <span className="text-sm font-semibold" style={{color:'var(--text)'}}>{ex.name}</span>
                    </div>
                    <p className="text-[11px] mt-1 leading-relaxed italic" style={{color:'var(--text-3)'}}>{ex.notes}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold tabular-nums" style={{color:'var(--text)'}}>{ex.sets} × {ex.reps}</div>
                    <div style={{fontSize:10, color:'var(--text-3)'}}>repos {ex.rest}</div>
                  </div>
                </div>
              </div>
            ))}
          </Card>

          {/* Phase navigation */}
          <div className="flex gap-2">
            {activePhase > 0 && (
              <button onClick={() => { setActivePhase(p => p - 1); setActiveWorkout(0) }}
                className="flex-1 py-3 rounded-2xl text-sm font-semibold transition-all active:scale-[0.97]"
                style={{border:'1px solid rgba(255,255,255,0.1)', color:'var(--text-2)'}}>
                ← Phase {activePhase}
              </button>
            )}
            {activePhase < 3 && (
              <button onClick={() => { setActivePhase(p => p + 1); setActiveWorkout(0) }}
                className="flex-1 py-3 rounded-2xl text-sm font-bold transition-all active:scale-[0.97]"
                style={{ background: PROGRAM_PHASES[activePhase + 1].color + '22', color: PROGRAM_PHASES[activePhase + 1].color, border: `1px solid ${PROGRAM_PHASES[activePhase + 1].color}30` }}>
                Phase {activePhase + 2} →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── PHOTOS ─────────────────────────────────────────────
function Photos({ photos, setPhotos, settings, weights }) {
  const [showUpload, setShowUpload] = useState(false)
  const [newPhoto, setNewPhoto] = useState({ front: null, side: null, back: null, weight: settings.weight, waist: '' })
  const [compare, setCompare] = useState(null)
  const frontRef = useRef()
  const sideRef = useRef()
  const backRef = useRef()
  const fileRefs = { front: frontRef, side: sideRef, back: backRef }

  const handleFile = (view, e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => setNewPhoto(prev => ({ ...prev, [view]: ev.target.result }))
    reader.readAsDataURL(file)
  }

  const savePhoto = () => {
    if (!newPhoto.front && !newPhoto.side && !newPhoto.back) return
    setPhotos([...photos, { date: today(), ...newPhoto }])
    setNewPhoto({ front: null, side: null, back: null, weight: settings.weight, waist: '' })
    setShowUpload(false)
  }

  const deletePhoto = (idx) => {
    setPhotos(photos.filter((_, i) => i !== idx))
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-2xl font-bold tracking-tight" style={{color:'var(--text)'}}>Photos</h2>
        <Btn small onClick={() => setShowUpload(true)}>
          <Plus size={14} className="inline mr-1" />Ajouter
        </Btn>
      </div>

      {photos.length === 0 ? (
        <Card className="text-center py-12">
          <div className="w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center"
            style={{background:'rgba(255,255,255,0.04)'}}>
            <Camera size={28} style={{color:'var(--text-3)'}} />
          </div>
          <p className="text-sm font-medium" style={{color:'var(--text-2)'}}>Aucune photo encore</p>
          <p className="text-xs mt-1" style={{color:'var(--text-3)'}}>Prends ta première photo pour suivre ta progression</p>
          <button onClick={() => setShowUpload(true)} className="mt-4 px-6 py-3 rounded-2xl font-bold text-sm transition-all active:scale-95"
            style={{background:'var(--accent)', color:'#000'}}>
            <Plus size={14} className="inline mr-1" />Première photo
          </button>
        </Card>
      ) : (
        <>
          {photos.length >= 2 && (
            <Card>
              <span className="uppercase tracking-wider font-semibold mb-2 block" style={{fontSize:10, color:'var(--text-2)'}}>Comparer deux dates :</span>
              <div className="flex gap-2 items-center">
                <select value={compare?.[0] ?? ''} onChange={e => setCompare([+e.target.value, compare?.[1] ?? photos.length - 1])}
                  className="flex-1 rounded-xl px-3 py-2.5 text-sm"
                  style={{background:'var(--surface-2)', border:'1px solid rgba(255,255,255,0.08)', color:'var(--text)'}}>
                  {photos.map((p, i) => <option key={i} value={i}>{fmtFull(p.date)}</option>)}
                </select>
                <span className="text-xs font-bold" style={{color:'var(--text-3)'}}>vs</span>
                <select value={compare?.[1] ?? ''} onChange={e => setCompare([compare?.[0] ?? 0, +e.target.value])}
                  className="flex-1 rounded-xl px-3 py-2.5 text-sm"
                  style={{background:'var(--surface-2)', border:'1px solid rgba(255,255,255,0.08)', color:'var(--text)'}}>
                  {photos.map((p, i) => <option key={i} value={i}>{fmtFull(p.date)}</option>)}
                </select>
              </div>
              {compare && (
                <div className="mt-3 space-y-3">
                  {['front', 'side', 'back'].map(view => {
                    const a = photos[compare[0]], b = photos[compare[1]]
                    if (!a?.[view] && !b?.[view]) return null
                    return (
                      <div key={view}>
                        <span className="text-xs text-[#888] capitalize mb-1 block">{view === 'front' ? 'Face' : view === 'side' ? 'Profil' : 'Dos'}</span>
                        <div className="grid grid-cols-2 gap-2">
                          {a?.[view] && <div><img src={a[view]} className="w-full rounded-lg" alt={view} /><span className="text-xs text-[#555]">{fmt(a.date)} — {a.weight}{settings.unit}</span></div>}
                          {b?.[view] && <div><img src={b[view]} className="w-full rounded-lg" alt={view} /><span className="text-xs text-[#555]">{fmt(b.date)} — {b.weight}{settings.unit}</span></div>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
          )}

          <div className="space-y-3">
            {[...photos].reverse().map((photo, i) => {
              const idx = photos.length - 1 - i
              return (
                <Card key={idx}>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <span className="text-sm font-bold" style={{color:'var(--text)'}}>{fmtFull(photo.date)}</span>
                      <div className="flex gap-3 mt-0.5" style={{fontSize:12, color:'var(--text-2)'}}>
                        <span>{photo.weight} {settings.unit}</span>
                        {photo.waist && <span>Tour de taille: {photo.waist}cm</span>}
                      </div>
                    </div>
                    <button onClick={() => deletePhoto(idx)}
                      className="w-9 h-9 rounded-xl flex items-center justify-center"
                      style={{background:'rgba(255,77,109,0.1)', color:'var(--red)'}}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {['front', 'side', 'back'].map(view => (
                      <div key={view}>
                        {photo[view] ? (
                          <img src={photo[view]} className="w-full aspect-[3/4] object-cover rounded-xl" alt={view} />
                        ) : (
                          <div className="w-full aspect-[3/4] rounded-xl flex items-center justify-center"
                            style={{background:'rgba(255,255,255,0.04)'}}>
                            <ImageIcon size={20} style={{color:'var(--text-3)'}} />
                          </div>
                        )}
                        <span className="block text-center mt-1" style={{fontSize:10, color:'var(--text-3)'}}>{view === 'front' ? 'Face' : view === 'side' ? 'Profil' : 'Dos'}</span>
                      </div>
                    ))}
                  </div>
                </Card>
              )
            })}
          </div>
        </>
      )}

      <Modal open={showUpload} onClose={() => setShowUpload(false)} title="Nouvelle photo">
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {['front', 'side', 'back'].map(view => (
              <div key={view}>
                <input ref={fileRefs[view]} type="file" accept="image/*" className="hidden" onChange={e => handleFile(view, e)} />
                <button onClick={() => fileRefs[view].current?.click()}
                  className="w-full aspect-[3/4] rounded-2xl flex flex-col items-center justify-center transition-all overflow-hidden active:scale-95"
                  style={{background:'rgba(255,255,255,0.04)', border:'2px dashed rgba(255,255,255,0.1)'}}>
                  {newPhoto[view] ? (
                    <img src={newPhoto[view]} className="w-full h-full object-cover" alt={view} />
                  ) : (
                    <>
                      <Camera size={22} style={{color:'var(--text-3)'}} className="mb-1" />
                      <span style={{fontSize:10, color:'var(--text-3)'}}>{view === 'front' ? 'Face' : view === 'side' ? 'Profil' : 'Dos'}</span>
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label={`Poids (${settings.unit})`} type="number" value={newPhoto.weight} onChange={e => setNewPhoto({ ...newPhoto, weight: +e.target.value })} />
            <Input label="Tour de taille (cm)" type="number" value={newPhoto.waist} onChange={e => setNewPhoto({ ...newPhoto, waist: e.target.value })} />
          </div>
          <Btn onClick={savePhoto} className="w-full">Sauvegarder</Btn>
        </div>
      </Modal>
    </div>
  )
}

// ─── HISTORY & JOURNAL ──────────────────────────────────
function History({ meals, workouts, photos, notes, setNotes, settings }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() } })
  const [selectedDay, setSelectedDay] = useState(null)

  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate()
  const firstDay = (new Date(month.y, month.m, 1).getDay() + 6) % 7

  const getDayData = useCallback((day) => {
    const ds = `${month.y}-${String(month.m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    return {
      date: ds,
      hasWorkout: workouts[ds]?.length > 0,
      hasMeals: Object.values(meals[ds] || {}).flat().length > 0,
      hasPhoto: photos.some(p => p.date === ds),
    }
  }, [month, workouts, meals, photos])

  const prevMonth = () => setMonth(m => m.m === 0 ? { y: m.y - 1, m: 11 } : { y: m.y, m: m.m - 1 })
  const nextMonth = () => setMonth(m => m.m === 11 ? { y: m.y + 1, m: 0 } : { y: m.y, m: m.m + 1 })

  const exportData = () => {
    const data = { meals, workouts, photos, notes, settings, exportDate: new Date().toISOString() }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `365pourpercer-export-${today()}.json`
    a.click(); URL.revokeObjectURL(url)
  }

  const monthName = new Date(month.y, month.m).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-2xl font-bold tracking-tight" style={{color:'var(--text)'}}>Journal</h2>
        <Btn small variant="secondary" onClick={exportData}>
          <FileJson size={14} className="inline mr-1" />Export
        </Btn>
      </div>

      <Card>
        <div className="flex items-center justify-between mb-4">
          <button onClick={prevMonth} className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{background:'rgba(255,255,255,0.05)', color:'var(--text-2)'}}>
            <ChevronLeft size={18} />
          </button>
          <span className="font-bold capitalize" style={{color:'var(--text)'}}>{monthName}</span>
          <button onClick={nextMonth} className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{background:'rgba(255,255,255,0.05)', color:'var(--text-2)'}}>
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center mb-2"
          style={{fontSize:11, color:'var(--text-3)', fontWeight:600}}>
          {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i}>{d}</span>)}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: firstDay }).map((_, i) => <div key={`e${i}`} />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1
            const data = getDayData(day)
            const isToday = data.date === today()
            const isSelected = selectedDay === data.date
            return (
              <button key={day} onClick={() => setSelectedDay(data.date)}
                className="relative aspect-square rounded-xl flex flex-col items-center justify-center text-sm transition-all"
                style={{
                  background: isToday ? 'rgba(0,200,255,0.15)' : isSelected ? 'rgba(255,255,255,0.07)' : 'transparent',
                  color: isToday ? 'var(--accent)' : 'var(--text)',
                  fontWeight: isToday ? 700 : 400,
                  outline: isSelected ? '1px solid rgba(0,200,255,0.4)' : 'none',
                }}>
                {day}
                <div className="flex gap-0.5 mt-0.5">
                  {data.hasWorkout && <div className="w-1 h-1 rounded-full" style={{background:'var(--green)'}} />}
                  {data.hasMeals && <div className="w-1 h-1 rounded-full" style={{background:'var(--blue)'}} />}
                  {data.hasPhoto && <div className="w-1 h-1 rounded-full" style={{background:'var(--orange)'}} />}
                </div>
              </button>
            )
          })}
        </div>

        <div className="flex gap-4 mt-3 justify-center" style={{fontSize:10, color:'var(--text-3)'}}>
          <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full" style={{background:'var(--green)'}} />Training</span>
          <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full" style={{background:'var(--blue)'}} />Nutrition</span>
          <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full" style={{background:'var(--orange)'}} />Photo</span>
        </div>
      </Card>

      {selectedDay && (
        <div ref={el => { if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100) }}>
          <DayDetail date={selectedDay} meals={meals} workouts={workouts} photos={photos} notes={notes} setNotes={setNotes} settings={settings} />
        </div>
      )}
    </div>
  )
}

function DayDetail({ date, meals, workouts, photos, notes, setNotes, settings }) {
  const dayMeals = meals[date] || {}
  const dayWorkout = workouts[date] || []
  const dayPhotos = photos.filter(p => p.date === date)
  const [note, setNote] = useState(notes[date] || '')

  const saveNote = () => setNotes({ ...notes, [date]: note })

  let totalCal = 0, totalP = 0, totalG = 0, totalL = 0
  Object.values(dayMeals).flat().forEach(item => {
    const r = item.qty / 100
    totalCal += item.cal * r; totalP += item.p * r; totalG += item.g * r; totalL += item.l * r
  })

  return (
    <div className="space-y-3">
      <h3 className="font-bold text-lg" style={{color:'var(--text)'}}>{fmtFull(date)}</h3>

      {dayWorkout.length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-2">
            <Dumbbell size={16} className="text-[#22c55e]" />
            <span className="font-semibold text-sm">Entraînement</span>
          </div>
          {dayWorkout.map((ex, i) => (
            <div key={i} className="mb-2">
              <span className="text-sm" style={{color:'var(--text)'}}>{ex.name}</span>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {ex.sets?.map((s, si) => (
                  <span key={si} className="text-xs px-2 py-0.5 rounded-lg"
                    style={{background:'rgba(255,255,255,0.05)', color:'var(--text-2)'}}>
                    {s.weight ? `${s.weight}kg x` : ''}{s.reps}r <span style={{color:'var(--text-3)'}}>RPE{s.rpe}</span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </Card>
      )}

      {Object.values(dayMeals).flat().length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{background:'rgba(91,141,238,0.12)'}}>
              <Utensils size={15} style={{color:'var(--blue)'}} />
            </div>
            <span className="font-semibold text-sm" style={{color:'var(--text)'}}>Nutrition — {Math.round(totalCal)} kcal</span>
          </div>
          <div className="flex gap-4 text-xs mb-3">
            <span style={{color:'var(--green)'}}>P: {Math.round(totalP)}g</span>
            <span style={{color:'var(--orange)'}}>G: {Math.round(totalG)}g</span>
            <span style={{color:'var(--blue)'}}>L: {Math.round(totalL)}g</span>
          </div>
          {MEAL_TYPES.map(mt => {
            const items = dayMeals[mt] || []
            if (items.length === 0) return null
            return (
              <div key={mt} className="mb-2">
                <span className="text-xs font-semibold uppercase tracking-wide" style={{color:'var(--text-2)'}}>{mt}</span>
                {items.map((item, i) => (
                  <div key={i} className="text-xs ml-2 mt-0.5" style={{color:'var(--text-2)'}}>
                    {item.name} — {item.qty}g ({Math.round(item.cal * item.qty / 100)} kcal)
                  </div>
                ))}
              </div>
            )
          })}
        </Card>
      )}

      {dayPhotos.length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{background:'rgba(255,160,64,0.12)'}}>
              <Camera size={15} style={{color:'var(--orange)'}} />
            </div>
            <span className="font-semibold text-sm" style={{color:'var(--text)'}}>Photos</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {dayPhotos.map((p, i) => ['front', 'side', 'back'].map(view => (
              p[view] && <img key={`${i}-${view}`} src={p[view]} className="w-full rounded-xl aspect-[3/4] object-cover" alt={view} />
            )))}
          </div>
        </Card>
      )}

      <Card>
        <div className="flex items-center gap-2 mb-3">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{background:'rgba(179,136,255,0.12)'}}>
            <Edit3 size={15} style={{color:'var(--purple)'}} />
          </div>
          <span className="font-semibold text-sm" style={{color:'var(--text)'}}>Notes</span>
        </div>
        <textarea value={note} onChange={e => setNote(e.target.value)}
          placeholder="Notes personnelles..."
          className="w-full rounded-xl px-4 py-3 text-sm resize-none min-h-[80px]"
          style={{background:'var(--surface-2)', border:'1px solid rgba(255,255,255,0.07)', color:'var(--text)', outline:'none'}} />
        <Btn small onClick={saveNote} className="mt-2"><Save size={12} className="inline mr-1" />Sauver</Btn>
      </Card>
    </div>
  )
}

// ─── SETTINGS ───────────────────────────────────────────
function SettingsPage({ settings, setSettings, weights, setWeights, onReset, logout, user }) {
  const [newWeight, setNewWeight] = useState(settings.weight)

  const addWeight = () => {
    setWeights([...weights.filter(w => w.date !== today()), { date: today(), value: newWeight }])
    setSettings({ ...settings, weight: newWeight })
  }

  const goalCalories = {
    'Prise de masse': Math.round(settings.weight * 35),
    'Maintien': Math.round(settings.weight * 30),
    'Sèche': Math.round(settings.weight * 25),
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold tracking-tight pt-1" style={{color:'var(--text)'}}>Réglages</h2>

      {/* Account card */}
      <Card>
        <h3 className="font-bold text-sm mb-3" style={{color:'var(--text)'}}>Compte</h3>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs mb-0.5" style={{color:'var(--text-2)'}}>Connecté en tant que</div>
            <div className="font-semibold text-sm" style={{color:'var(--accent)'}}>{user?.email}</div>
          </div>
          <Btn variant="secondary" small onClick={logout}>Déconnexion</Btn>
        </div>
      </Card>

      <Card>
        <h3 className="font-bold text-sm mb-3 flex items-center gap-2" style={{color:'var(--text)'}}>
          <Weight size={16} style={{color:'var(--purple)'}} />Poids corporel
        </h3>
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <Input label={`Poids actuel (${settings.unit})`} type="number" value={newWeight} onChange={e => setNewWeight(+e.target.value)} />
          </div>
          <Btn onClick={addWeight}>Mettre à jour</Btn>
        </div>
        {weights.length > 0 && (
          <div className="mt-3 space-y-1.5 max-h-32 overflow-y-auto">
            {[...weights].reverse().slice(0, 5).map((w, i) => (
              <div key={i} className="flex justify-between text-xs">
                <span style={{color:'var(--text-2)'}}>{fmtFull(w.date)}</span>
                <span className="font-bold tabular-nums" style={{color:'var(--text)'}}>{w.value} {settings.unit}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h3 className="font-bold text-sm mb-3 flex items-center gap-2" style={{color:'var(--text)'}}>
          <Target size={16} style={{color:'var(--green)'}} />Objectif
        </h3>
        <div className="grid grid-cols-3 gap-2">
          {GOALS.map(g => (
            <button key={g} onClick={() => setSettings({ ...settings, goal: g, calories: goalCalories[g] })}
              className="py-3.5 rounded-2xl text-sm font-semibold transition-all active:scale-[0.97]"
              style={settings.goal === g
                ? { background:'var(--accent)', color:'#000', fontWeight:700 }
                : { background:'rgba(255,255,255,0.05)', color:'var(--text-2)' }}>
              {g}
            </button>
          ))}
        </div>
        <p className="text-xs mt-2" style={{color:'var(--text-2)'}}>Calories recommandées : <strong style={{color:'var(--text)'}}>{goalCalories[settings.goal]} kcal/jour</strong></p>
      </Card>

      <Card>
        <h3 className="font-bold text-sm mb-3 flex items-center gap-2" style={{color:'var(--text)'}}>
          <SlidersHorizontal size={16} style={{color:'var(--blue)'}} />Objectifs nutritionnels
        </h3>
        <div className="space-y-3">
          <Input label="Calories journalières" type="number" value={settings.calories} onChange={e => setSettings({ ...settings, calories: +e.target.value })} />
          <div className="grid grid-cols-3 gap-3">
            <Input label="Protéines (g)" type="number" value={settings.protein} onChange={e => setSettings({ ...settings, protein: +e.target.value })} />
            <Input label="Glucides (g)" type="number" value={settings.carbs} onChange={e => setSettings({ ...settings, carbs: +e.target.value })} />
            <Input label="Lipides (g)" type="number" value={settings.fat} onChange={e => setSettings({ ...settings, fat: +e.target.value })} />
          </div>
          <p className="text-xs" style={{color:'var(--text-2)'}}>Suggestion protéines : {Math.round(settings.weight * 2)}g (2g/kg)</p>
        </div>
      </Card>

      <Card>
        <h3 className="font-bold text-sm mb-3" style={{color:'var(--text)'}}>Unités</h3>
        <div className="flex gap-2">
          {['kg', 'lbs'].map(u => (
            <button key={u} onClick={() => setSettings({ ...settings, unit: u })}
              className="px-6 py-3 rounded-2xl text-sm font-semibold transition-all active:scale-[0.97]"
              style={settings.unit === u
                ? { background:'var(--accent)', color:'#000', fontWeight:700 }
                : { background:'rgba(255,255,255,0.05)', color:'var(--text-2)' }}>
              {u}
            </button>
          ))}
        </div>
      </Card>

      <Card style={{borderColor:'rgba(255,77,109,0.2)', background:'rgba(255,77,109,0.04)'}}>
        <h3 className="font-bold text-sm mb-3" style={{color:'var(--red)'}}>Zone de danger</h3>
        <Btn variant="danger" className="w-full" onClick={onReset}>Réinitialiser toutes les données</Btn>
      </Card>
    </div>
  )
}
