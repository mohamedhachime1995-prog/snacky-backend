import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../lib/api";
import { Loader2, ChevronLeft } from "lucide-react";
import ProductCard from "../components/ProductCard";
import { Button } from "../components/ui/button";

const SLUG_TO_CATEGORY = {
    tacos: "طاكوس",
    sandwich: "ساندويتش",
    pastichio: "باستيشيو",
    drinks: "مشروبات",
};

const SLUG_TO_GRADIENT = {
    tacos: "from-orange-50 via-red-50 to-white",
    sandwich: "from-yellow-50 via-orange-50 to-white",
    pastichio: "from-red-50 via-orange-50 to-white",
    drinks: "from-orange-50 via-yellow-50 to-white",
};

export default function CategoryPage() {
    const { slug } = useParams();
    const navigate = useNavigate();
    const category = SLUG_TO_CATEGORY[slug];
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const load = async () => {
            try {
                const { data } = await api.get("/products");
                setProducts(data.filter((p) => p.category === category));
            } finally {
                setLoading(false);
            }
        };
        load();
        const id = setInterval(load, 20000);
        return () => clearInterval(id);
    }, [category]);

    if (!category) {
        return (
            <div className="container mx-auto px-4 py-16 text-center">
                <p className="text-muted-foreground mb-4">القسم غير موجود</p>
                <Button onClick={() => navigate("/")} className="rounded-full bg-snacky-orange text-white">
                    الرئيسية
                </Button>
            </div>
        );
    }

    return (
        <div className={`min-h-screen bg-gradient-to-b ${SLUG_TO_GRADIENT[slug]}`}>
            <div className="container mx-auto px-4 md:px-8 py-8 md:py-12">
                <div className="mb-8 flex items-center gap-4">
                    <button
                        data-testid="back-to-home"
                        onClick={() => navigate("/")}
                        className="h-11 w-11 rounded-full bg-white hover:bg-orange-50 shadow-sm flex items-center justify-center transition-colors"
                        aria-label="رجوع"
                    >
                        <ChevronLeft className="h-5 w-5 rotate-180 text-snacky-orange" />
                    </button>
                    <div>
                        <div className="text-xs font-bold text-snacky-orange uppercase tracking-widest">
                            قسم
                        </div>
                        <h1 className="text-3xl sm:text-4xl font-black text-foreground">
                            {category}
                        </h1>
                    </div>
                </div>

                {loading ? (
                    <div className="flex justify-center py-20">
                        <Loader2 className="h-10 w-10 animate-spin text-snacky-orange" />
                    </div>
                ) : products.length === 0 ? (
                    <div className="text-center py-20 text-muted-foreground">
                        لا توجد منتجات في هذا القسم
                    </div>
                ) : (
                    <div
                        data-testid="product-grid"
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
                    >
                        {products.map((p, idx) => (
                            <ProductCard key={p.id} product={p} index={idx} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
