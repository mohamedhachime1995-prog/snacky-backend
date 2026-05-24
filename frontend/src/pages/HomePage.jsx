import { useEffect, useState, useMemo } from "react";
import api from "../lib/api";
import ProductCard from "../components/ProductCard";
import { Loader2, Flame, Sparkles, Clock, MapPin } from "lucide-react";
import { useLocation as useGeoLocation } from "../context/LocationContext";

export default function HomePage() {
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeCat, setActiveCat] = useState("الكل");
    const { distanceKm } = useGeoLocation();

    const load = async () => {
        try {
            const [prodRes, catRes] = await Promise.all([
                api.get("/products"),
                api.get("/categories"),
            ]);
            setProducts(prodRes.data);
            setCategories(catRes.data);
        } catch (e) {
            console.error("Failed to load products", e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
        // Live refresh every 20s to pick up admin availability/order changes
        const id = setInterval(load, 20000);
        return () => clearInterval(id);
    }, []);

    const orderedProducts = useMemo(() => {
        if (!categories.length) return products;
        const catRank = new Map(categories.map((c, i) => [c, i]));
        return [...products].sort((a, b) => {
            const ra = catRank.has(a.category) ? catRank.get(a.category) : 999;
            const rb = catRank.has(b.category) ? catRank.get(b.category) : 999;
            if (ra !== rb) return ra - rb;
            return (a.display_order ?? 0) - (b.display_order ?? 0);
        });
    }, [products, categories]);

    const filtered = useMemo(() => {
        if (activeCat === "الكل") return orderedProducts;
        return orderedProducts.filter((p) => p.category === activeCat);
    }, [orderedProducts, activeCat]);

    const tabsList = useMemo(() => ["الكل", ...categories], [categories]);

    return (
        <div className="min-h-screen bg-white">
            {/* Hero (kept minimal) */}
            <section className="snacky-hero-gradient">
                <div className="container mx-auto px-4 md:px-8 py-10 md:py-14">
                    <div className="max-w-3xl mx-auto text-center">
                        <div className="inline-flex items-center gap-2 bg-snacky-yellow/30 border border-snacky-yellow/60 rounded-full px-4 py-1.5 mb-5">
                            <Flame className="h-4 w-4 text-snacky-red" />
                            <span className="text-xs font-bold text-snacky-red">
                                توصيل سريع داخل محيط الكلية
                            </span>
                        </div>
                        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black leading-tight tracking-tight">
                            <span className="text-foreground">شنو</span>{" "}
                            <span className="text-snacky-orange">تشهيتي</span>{" "}
                            <span className="text-foreground">اليوم؟</span>
                        </h1>
                        <p className="mt-4 text-base sm:text-lg text-muted-foreground max-w-md mx-auto leading-relaxed">
                            إختار من القائمة، أضف للسلة، وكنوصلوه ليك حتى لباب الكلية.
                        </p>

                        <div className="mt-6 flex flex-wrap justify-center gap-3">
                            <div className="flex items-center gap-2 bg-white rounded-2xl px-4 py-2.5 border border-orange-100 shadow-sm">
                                <Clock className="h-4 w-4 text-snacky-orange" />
                                <span className="text-sm font-bold">10-25 دقيقة</span>
                            </div>
                            <div className="flex items-center gap-2 bg-white rounded-2xl px-4 py-2.5 border border-orange-100 shadow-sm">
                                <Sparkles className="h-4 w-4 text-snacky-red" />
                                <span className="text-sm font-bold">طازج 100%</span>
                            </div>
                            {Number.isFinite(distanceKm) && (
                                <div
                                    data-testid="location-badge"
                                    className="flex items-center gap-2 bg-green-50 rounded-2xl px-4 py-2.5 border border-green-200 shadow-sm"
                                >
                                    <MapPin className="h-4 w-4 text-green-600" />
                                    <span className="text-sm font-bold text-green-700">
                                        على بعد {distanceKm.toFixed(2)} كلم
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* Menu */}
            <section className="container mx-auto px-4 md:px-8 py-12 md:py-16">
                {/* Centered heading */}
                <div className="text-center mb-8">
                    <h2 className="text-3xl sm:text-4xl font-black text-foreground tracking-tight">
                        قائمة الطعام
                    </h2>
                    <p className="text-muted-foreground mt-1">
                        إختار لي بغيتي وضيفو للسلة
                    </p>
                </div>

                {/* Category pills */}
                <div
                    className="flex flex-wrap justify-center gap-2 mb-10"
                    data-testid="category-filters"
                >
                    {tabsList.map((cat) => (
                        <button
                            key={cat}
                            data-testid={`category-${cat}`}
                            onClick={() => setActiveCat(cat)}
                            className={`rounded-full px-5 py-2 font-bold text-sm transition-all ${
                                activeCat === cat
                                    ? "bg-snacky-orange text-white shadow-lg shadow-orange-300/50 scale-105"
                                    : "bg-orange-50 text-foreground hover:bg-orange-100"
                            }`}
                        >
                            {cat}
                        </button>
                    ))}
                </div>

                {loading ? (
                    <div className="flex justify-center py-20">
                        <Loader2 className="h-10 w-10 animate-spin text-snacky-orange" />
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="text-center py-20 text-muted-foreground">
                        لا توجد منتجات في هذه الفئة
                    </div>
                ) : (
                    <div
                        data-testid="product-grid"
                        className="grid grid-cols-1 sm:grid-cols-2 gap-5 max-w-4xl mx-auto"
                    >
                        {filtered.map((p, idx) => (
                            <ProductCard key={p.id} product={p} index={idx} />
                        ))}
                    </div>
                )}
            </section>

            <footer className="border-t border-orange-100 mt-10 py-8 text-center text-sm text-muted-foreground">
                <p>
                    <span className="font-bold text-snacky-orange">Snacky</span> · صنع بحب 🧡 في المغرب
                </p>
            </footer>
        </div>
    );
}
