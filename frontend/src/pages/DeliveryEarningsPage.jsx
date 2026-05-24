import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Button } from "../components/ui/button";
import {
    Loader2, ChevronLeft, Wallet, Package, TrendingUp, Calendar,
} from "lucide-react";

export default function DeliveryEarningsPage() {
    const navigate = useNavigate();
    const { user, loading: authLoading } = useAuth();
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (authLoading) return;
        if (!user || user.role !== "delivery") {
            navigate("/delivery/login", { replace: true });
            return;
        }
        (async () => {
            try {
                const { data } = await api.get("/delivery/earnings");
                setStats(data);
            } finally {
                setLoading(false);
            }
        })();
    }, [user, authLoading, navigate]);

    if (loading || authLoading || !stats) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="h-10 w-10 animate-spin text-snacky-orange" />
            </div>
        );
    }

    const Card = ({ title, count, total, gradient, icon: Icon }) => (
        <div className="bg-white rounded-3xl border border-orange-100 p-5 snacky-card-shadow">
            <div className={`h-12 w-12 rounded-2xl bg-gradient-to-br ${gradient} flex items-center justify-center mb-3 shadow-md`}>
                <Icon className="h-6 w-6 text-white" strokeWidth={2.5} />
            </div>
            <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{title}</div>
            <div className="flex items-baseline gap-1 mt-1">
                <span className="text-3xl font-black text-snacky-red">{Number(total).toFixed(0)}</span>
                <span className="text-sm font-bold text-snacky-red">درهم</span>
            </div>
            <div className="text-xs text-muted-foreground mt-1">
                <span className="font-bold text-foreground">{count}</span> طلب تم تسليمه
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-gradient-to-b from-orange-50/40 to-white pb-10">
            <header className="bg-white border-b border-orange-100 sticky top-0 z-20">
                <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
                    <button
                        onClick={() => navigate("/delivery")}
                        className="h-10 w-10 rounded-full bg-orange-50 hover:bg-orange-100 flex items-center justify-center"
                    >
                        <ChevronLeft className="h-5 w-5 rotate-180 text-snacky-orange" />
                    </button>
                    <div>
                        <div className="font-black text-base flex items-center gap-1.5">
                            <Wallet className="h-4 w-4 text-snacky-orange" />
                            أرباحي
                        </div>
                        <div className="text-[11px] text-muted-foreground">{user.name}</div>
                    </div>
                </div>
            </header>

            <main className="max-w-2xl mx-auto px-4 py-6 space-y-4">
                <Card
                    title="اليوم"
                    count={stats.today.count}
                    total={stats.today.total_collected}
                    gradient="from-snacky-orange to-snacky-red"
                    icon={Calendar}
                />
                <Card
                    title="هذا الأسبوع"
                    count={stats.week.count}
                    total={stats.week.total_collected}
                    gradient="from-purple-500 to-pink-500"
                    icon={TrendingUp}
                />

                <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-4 text-xs">
                    <p className="font-bold text-yellow-900 mb-1">💡 ملاحظة</p>
                    <p className="text-yellow-800 leading-relaxed">
                        الأرقام كتجمع الفلوس لي حصلتي عليها من الزبائن. الأسبوع كيبدا من الإثنين.
                    </p>
                </div>
            </main>
        </div>
    );
}
