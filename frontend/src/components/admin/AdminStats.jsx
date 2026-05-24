import { Package, ScrollText, Clock, CheckCircle2, Users, DollarSign, TrendingUp } from "lucide-react";

const CARDS = [
    { key: "total_orders", label: "إجمالي الطلبات", icon: ScrollText, color: "from-snacky-orange to-snacky-red" },
    { key: "pending", label: "قيد التحضير", icon: Clock, color: "from-yellow-400 to-orange-500" },
    { key: "ready", label: "جاهز للاستلام", icon: CheckCircle2, color: "from-green-400 to-green-600" },
    { key: "completed", label: "مكتمل", icon: CheckCircle2, color: "from-gray-400 to-gray-600" },
    { key: "revenue_expected", label: "المداخيل المفترضة (د)", icon: TrendingUp, color: "from-amber-400 to-orange-500" },
    { key: "revenue_realized", label: "المداخيل المحققة (د)", icon: DollarSign, color: "from-snacky-red to-snacky-orange-dark" },
    { key: "total_products", label: "المنتجات", icon: Package, color: "from-snacky-yellow to-snacky-orange" },
    { key: "total_users", label: "الزبائن", icon: Users, color: "from-purple-400 to-pink-500" },
];

const MONEY_KEYS = new Set(["revenue", "revenue_expected", "revenue_realized"]);

export default function AdminStats({ stats }) {
    return (
        <div
            data-testid="admin-stats"
            className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3 md:gap-4"
        >
            {CARDS.map(({ key, label, icon: Icon, color }) => (
                <div
                    key={key}
                    data-testid={`stat-${key}`}
                    className="bg-white rounded-2xl p-4 border border-orange-100 snacky-card-shadow"
                >
                    <div className={`h-10 w-10 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center mb-2 shadow-sm`}>
                        <Icon className="h-5 w-5 text-white" strokeWidth={2.5} />
                    </div>
                    <div className="text-2xl font-black text-foreground">
                        {stats ? (MONEY_KEYS.has(key) ? Number(stats[key] ?? 0).toFixed(0) : (stats[key] ?? 0)) : "—"}
                    </div>
                    <div className="text-xs font-bold text-muted-foreground mt-0.5">{label}</div>
                </div>
            ))}
        </div>
    );
}
