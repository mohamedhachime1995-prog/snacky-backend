import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { formatApiErrorDetail } from "../lib/api";
import { Button } from "../components/ui/button";
import {
    Tabs,
    TabsList,
    TabsTrigger,
    TabsContent,
} from "../components/ui/tabs";
import ProductManager from "../components/admin/ProductManager";
import OrderManager from "../components/admin/OrderManager";
import AdminStats from "../components/admin/AdminStats";
import DeliveryAgentsManager from "../components/admin/DeliveryAgentsManager";
import AppSettingsPanel from "../components/admin/AppSettingsPanel";
import { useAuth } from "../context/AuthContext";
import { AppLogoMark } from "../context/AppSettingsContext";
import {
    LayoutDashboard,
    Package,
    ScrollText,
    LogOut,
    UtensilsCrossed,
    Home,
    Bike,
    Truck,
    Settings as SettingsIcon,
    Archive,
} from "lucide-react";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "../components/ui/alert-dialog";
import ArchivePanel from "../components/admin/ArchivePanel";
import { toast } from "sonner";

export default function AdminPage() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [stats, setStats] = useState(null);
    const [archiveTick, setArchiveTick] = useState(0);
    const [confirmArchive, setConfirmArchive] = useState(false);
    const [archiving, setArchiving] = useState(false);
    const [tab, setTab] = useState("orders");

    const loadStats = async () => {
        try {
            const { data } = await api.get("/admin/stats");
            setStats(data);
        } catch (e) {
            console.error(formatApiErrorDetail(e.response?.data?.detail));
        }
    };

    useEffect(() => {
        loadStats();
        const id = setInterval(loadStats, 30000);
        return () => clearInterval(id);
    }, []);

    const handleLogout = async () => {
        await logout();
        navigate("/login");
    };

    const handleArchive = async () => {
        setArchiving(true);
        try {
            const { data } = await api.post("/admin/orders/archive", {});
            toast.success(
                `تمت أرشفة ${data.archived_count} طلب`,
                { description: `بقايا اليوم: ${data.stats?.total_revenue?.toFixed?.(0) || 0} درهم · المداخيل صافرت` }
            );
            setConfirmArchive(false);
            loadStats();
            setArchiveTick((t) => t + 1);
            setTab("archive");
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setArchiving(false);
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-b from-orange-50/40 to-white">
            {/* Admin Header */}
            <header className="bg-white border-b border-orange-100 sticky top-0 z-30">
                <div className="container mx-auto px-4 md:px-8 py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <AppLogoMark
                            fallback={
                                <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-snacky-orange to-snacky-red flex items-center justify-center shadow-md">
                                    <UtensilsCrossed className="h-5 w-5 text-white" strokeWidth={2.5} />
                                </div>
                            }
                        />
                        <div>
                            <div className="font-black text-lg leading-tight text-snacky-orange">
                                Snacky · Admin
                            </div>
                            <div className="text-[11px] text-muted-foreground -mt-0.5">
                                لوحة التحكم
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="hidden md:inline text-sm font-bold text-muted-foreground">
                            {user?.name}
                        </span>
                        <Button
                            data-testid="admin-archive-today-btn"
                            onClick={() => setConfirmArchive(true)}
                            className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold h-10 px-3 md:px-4 shadow-md"
                        >
                            <Archive className="h-4 w-4 md:ml-1" />
                            <span className="hidden sm:inline">أرشفة اليوم</span>
                        </Button>
                        <Button
                            data-testid="admin-delivery-platform-btn"
                            onClick={() => navigate("/delivery-admin")}
                            variant="outline"
                            className="rounded-full border-2 border-blue-200 text-blue-600 hover:bg-blue-50 font-bold h-10 px-3 md:px-4"
                        >
                            <Truck className="h-4 w-4 md:ml-1" />
                            <span className="hidden sm:inline">منصة التوصيل</span>
                        </Button>
                        <Button
                            data-testid="admin-back-home"
                            onClick={() => navigate("/")}
                            variant="outline"
                            className="rounded-full border-2 border-orange-200 text-snacky-orange hover:bg-orange-50 font-bold h-10 px-3 md:px-4"
                        >
                            <Home className="h-4 w-4 md:ml-1" />
                            <span className="hidden sm:inline">المتجر</span>
                        </Button>
                        <Button
                            data-testid="admin-logout-btn"
                            onClick={handleLogout}
                            variant="outline"
                            className="rounded-full border-2 border-snacky-red/40 text-snacky-red hover:bg-snacky-red hover:text-white font-bold h-10 px-3 md:px-4"
                        >
                            <LogOut className="h-4 w-4 md:ml-1" />
                            <span className="hidden sm:inline">خروج</span>
                        </Button>
                    </div>
                </div>
            </header>

            <div className="container mx-auto px-4 md:px-8 py-6 md:py-10">
                <div className="mb-6">
                    <h1 className="text-3xl sm:text-4xl font-black flex items-center gap-3">
                        <LayoutDashboard className="h-8 w-8 text-snacky-orange" />
                        لوحة التحكم
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        دير المنتجات والطلبات من هنا
                    </p>
                </div>

                <AdminStats stats={stats} />

                <Tabs value={tab} onValueChange={setTab} className="mt-8">
                    <TabsList
                        data-testid="admin-tabs"
                        className="bg-white border border-orange-100 rounded-2xl p-1.5 h-auto"
                    >
                        <TabsTrigger
                            value="orders"
                            data-testid="tab-orders"
                            className="rounded-xl font-bold data-[state=active]:bg-snacky-orange data-[state=active]:text-white data-[state=active]:shadow-md px-4 py-2"
                        >
                            <ScrollText className="h-4 w-4 ml-1.5" />
                            الطلبات
                        </TabsTrigger>
                        <TabsTrigger
                            value="archive"
                            data-testid="tab-archive"
                            className="rounded-xl font-bold data-[state=active]:bg-snacky-orange data-[state=active]:text-white data-[state=active]:shadow-md px-4 py-2"
                        >
                            <Archive className="h-4 w-4 ml-1.5" />
                            الأرشيف
                        </TabsTrigger>
                        <TabsTrigger
                            value="products"
                            data-testid="tab-products"
                            className="rounded-xl font-bold data-[state=active]:bg-snacky-orange data-[state=active]:text-white data-[state=active]:shadow-md px-4 py-2"
                        >
                            <Package className="h-4 w-4 ml-1.5" />
                            المنتجات
                        </TabsTrigger>
                        <TabsTrigger
                            value="settings"
                            data-testid="tab-settings"
                            className="rounded-xl font-bold data-[state=active]:bg-snacky-orange data-[state=active]:text-white data-[state=active]:shadow-md px-4 py-2"
                        >
                            <SettingsIcon className="h-4 w-4 ml-1.5" />
                            الإعدادات
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="orders" className="mt-6">
                        <OrderManager onChange={loadStats} />
                    </TabsContent>
                    <TabsContent value="archive" className="mt-6">
                        <ArchivePanel refreshKey={archiveTick} />
                    </TabsContent>
                    <TabsContent value="products" className="mt-6">
                        <ProductManager onChange={loadStats} />
                    </TabsContent>
                    <TabsContent value="settings" className="mt-6">
                        <AppSettingsPanel />
                    </TabsContent>
                </Tabs>
            </div>

            {/* Archive confirmation modal */}
            <AlertDialog open={confirmArchive} onOpenChange={setConfirmArchive}>
                <AlertDialogContent dir="rtl" data-testid="admin-archive-confirm" className="rounded-3xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-right flex items-center gap-2">
                            <Archive className="h-5 w-5 text-snacky-orange" />
                            أرشفة طلبات اليوم
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-right leading-relaxed">
                            واش متأكد بغيتي تأرشف طلبات اليوم؟
                            <br />
                            <span className="block mt-2 text-xs">
                                • غادي تنقل {stats?.total_orders ?? "—"} طلب لأرشيف اليوم
                                <br />
                                • تحفظ الإحصائيات الكاملة (المبيعات، أفضل مندوب، أكثر المنتجات...)
                                <br />
                                • صفحة الطلبات تصفّى — تبدا نهار جديد خاوي ✨
                                <br />
                                • <b>البيانات ما تتمسحش</b> — تقدر ترجع لها فأي وقت من تاب "الأرشيف"
                            </span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel className="rounded-full font-bold" disabled={archiving}>
                            إلغاء
                        </AlertDialogCancel>
                        <AlertDialogAction
                            data-testid="admin-archive-confirm-btn"
                            onClick={(e) => { e.preventDefault(); handleArchive(); }}
                            disabled={archiving}
                            className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark font-bold"
                        >
                            {archiving ? "جاري الأرشفة..." : "نعم، أرشف اليوم"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
