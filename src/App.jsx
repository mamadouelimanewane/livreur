import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/useAuth'
import AdminLayout from './layouts/AdminLayout'
import LoginPage from './pages/auth/LoginPage'
import AIChatWidget from './components/AIChatWidget'
import AppLauncher from './pages/AppLauncher'

// Dashboard
import DashboardPage from './pages/dashboard/DashboardPage'

// Users
import UsersPage from './pages/users/UsersPage'

// Drivers
import DriversPage from './pages/drivers/DriversPage'
import DriverStatusPage from './pages/drivers/DriverStatusPage'
import VehicleBasedDriversPage from './pages/drivers/VehicleBasedDriversPage'
import AddDriverPage from './pages/drivers/AddDriverPage'
import BasicSignupPage from './pages/drivers/BasicSignupPage'
import PendingDriversPage from './pages/drivers/PendingDriversPage'
import RejectedDriversPage from './pages/drivers/RejectedDriversPage'
import TempRejectedDriversPage from './pages/drivers/TempRejectedDriversPage'
import OnlineReportPage from './pages/drivers/OnlineReportPage'
import ExpiringDocsPage from './pages/drivers/ExpiringDocsPage'
import ExpiredDocsPage from './pages/drivers/ExpiredDocsPage'
import VehiclesPage from './pages/drivers/VehiclesPage'
import DriverMapPage from './pages/drivers/DriverMapPage'
import DriverDetailPage from './pages/drivers/DriverDetailPage'
import HeatmapPage from './pages/drivers/HeatmapPage'

// Reports
import ReportsLayout from './pages/reports/ReportsLayout'
import FinancialReportPage from './pages/reports/FinancialReportPage'
import OperationsReportPage from './pages/reports/OperationsReportPage'
import DriversReportPage from './pages/reports/DriversReportPage'
import LiveDashboardPage from './pages/reports/LiveDashboardPage'

// Delivery
import ProductsPage from './pages/delivery/ProductsPage'
import RidesPage from './pages/delivery/RidesPage'

// Taxi
import TaxiRidesPage from './pages/taxi/TaxiRidesPage'

// Setup
import CountriesPage from './pages/setup/CountriesPage'
import DocumentsPage from './pages/setup/DocumentsPage'
import ServicesPage from './pages/setup/ServicesPage'
import ZonesPage from './pages/setup/ZonesPage'
import BannersPage from './pages/setup/BannersPage'
import WeightUnitsPage from './pages/setup/WeightUnitsPage'
import MapMarkersPage from './pages/setup/MapMarkersPage'
import PricingParamsPage from './pages/setup/PricingParamsPage'
import PriceCardsPage from './pages/setup/PriceCardsPage'
import PromoCodesPage from './pages/setup/PromoCodesPage'
import DatabaseSetupPage from './pages/setup/DatabaseSetupPage'

// Dispatch
import ManualDispatchPage from './pages/dispatch/ManualDispatchPage'

// Support
import SosPage from './pages/support/SosPage'
import SosRequestsPage from './pages/support/SosRequestsPage'
import CustomerServicePage from './pages/support/CustomerServicePage'

// Content
import PagesPage from './pages/content/PagesPage'
import CmsPage from './pages/content/CmsPage'
import AppStringsPage from './pages/content/AppStringsPage'
import AppStringsV2Page from './pages/content/AppStringsV2Page'
import AdminStringsPage from './pages/content/AdminStringsPage'
import PaymentOptionsPage from './pages/content/PaymentOptionsPage'
import PromotionsPage from './pages/content/PromotionsPage'
import WalletRechargePage from './pages/content/WalletRechargePage'

// Transactions
import CashoutPage from './pages/transactions/CashoutPage'
import MobileMoneyTestPage from './pages/transactions/MobileMoneyTestPage'

// Settings
import AdminsPage from './pages/settings/AdminsPage'
import RolesPage from './pages/settings/RolesPage'
import GeneralSettingsPage from './pages/settings/GeneralSettingsPage'
import BookingConfigPage from './pages/settings/BookingConfigPage'
import DriverConfigPage from './pages/settings/DriverConfigPage'
import EmailConfigPage from './pages/settings/EmailConfigPage'
import EmailTemplatePage from './pages/settings/EmailTemplatePage'
import ServiceTypePage from './pages/settings/ServiceTypePage'
import NavigationDrawerPage from './pages/settings/NavigationDrawerPage'
import AppUrlPage from './pages/settings/AppUrlPage'
import PushNotificationsPage from './pages/settings/PushNotificationsPage'
import CancelReasonsPage from './pages/settings/CancelReasonsPage'
import PaymentMethodPage from './pages/settings/PaymentMethodPage'

// Mobile Apps
import MobileUserApp from './pages/mobile/MobileUserApp'
import MobileDriverApp from './pages/mobile/MobileDriverApp'

// New Features - Additional Pages
import AnalyticsPage from './pages/reports/AnalyticsPage'
import ScheduledRidesPage from './pages/setup/ScheduledRidesPage'
import DriverBonusesPage from './pages/drivers/DriverBonusesPage'

// World-Class Features — TIER 1
import RealtimeTrackingPage from './pages/tracking/RealtimeTrackingPage'
import InAppChatPage from './pages/chat/InAppChatPage'
import AdvancedRatingsPage from './pages/ratings/AdvancedRatingsPage'
import DeliveryProofPage from './pages/delivery/DeliveryProofPage'

// World-Class Features — TIER 2
import CorporatePage from './pages/corporate/CorporatePage'
import AdvancedBookingsPage from './pages/bookings/AdvancedBookingsPage'
import MultiStopPage from './pages/rides/MultiStopPage'
import AIDispatchV2Page from './pages/dispatch/AIDispatchV2Page'

// World-Class Features — TIER 3
import AdvancedAnalyticsPage from './pages/analytics/AdvancedAnalyticsPage'
import TipsPayoutPage from './pages/finance/TipsPayoutPage'
import RideCheckPage from './pages/safety/RideCheckPage'
import DriverPremiumPage from './pages/drivers/DriverPremiumPage'

// World-Class Features — TIER 4
import SuperAppPage from './pages/super-app/SuperAppPage'
import PublicAPIPage from './pages/api/PublicAPIPage'

// World-Class Features — TIER 5
import FeatureFlagsPage from './pages/settings/FeatureFlagsPage'
import SmartNotificationsPage from './pages/notifications/SmartNotificationsPage'
import DarkModePreviewPage from './pages/settings/DarkModePreviewPage'

/* --------------------------------------------------
   Protected route wrapper
-------------------------------------------------- */
function SessionLoader() {
  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: '#f4f6f9', color: '#64748b', fontSize: 14, fontWeight: 600,
    }}>
      Chargement de la session…
    </div>
  )
}

function RequireAuth({ children }) {
  const { user, isLoading } = useAuth()
  if (isLoading) return <SessionLoader />
  if (!user) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  return (
    <>
    <Routes>
      {/* Public */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<AppLauncher />} />

      {/* Applications mobiles : elles consomment l'API protégée, donc session requise */}
      <Route path="/mobile/user" element={<RequireAuth><MobileUserApp /></RequireAuth>} />
      <Route path="/mobile/driver" element={<RequireAuth><MobileDriverApp /></RequireAuth>} />

      {/* Protected routes inside AdminLayout */}
      <Route
        element={
          <RequireAuth>
            <AdminLayout />
          </RequireAuth>
        }
      >
        {/* Dashboard */}
        <Route path="/dashboard" element={<DashboardPage />} />

        {/* Users */}
        <Route path="/users" element={<UsersPage />} />

        {/* Drivers */}
        <Route path="/drivers/all" element={<DriversPage />} />
        <Route path="/drivers/status" element={<DriverStatusPage />} />
        <Route path="/drivers/vehicle-based" element={<VehicleBasedDriversPage />} />
        <Route path="/drivers/add" element={<AddDriverPage />} />
        <Route path="/drivers/basic-signup" element={<BasicSignupPage />} />
        <Route path="/drivers/pending" element={<PendingDriversPage />} />
        <Route path="/drivers/rejected" element={<RejectedDriversPage />} />
        <Route path="/drivers/temp-rejected" element={<TempRejectedDriversPage />} />
        <Route path="/drivers/online-report" element={<OnlineReportPage />} />
        <Route path="/drivers/expiring-docs" element={<ExpiringDocsPage />} />
        <Route path="/drivers/expired-docs" element={<ExpiredDocsPage />} />
        <Route path="/drivers/vehicles" element={<VehiclesPage />} />
        <Route path="/drivers/map" element={<DriverMapPage />} />
        <Route path="/drivers/heatmap" element={<HeatmapPage />} />
        <Route path="/drivers/:driverId" element={<DriverDetailPage />} />

        {/* Delivery */}
        <Route path="/delivery/products" element={<ProductsPage />} />
        <Route path="/delivery/rides/active" element={<RidesPage type="active" />} />
        <Route path="/delivery/rides/completed" element={<RidesPage type="completed" />} />
        <Route path="/delivery/rides/cancelled" element={<RidesPage type="cancelled" />} />
        <Route path="/delivery/rides/failed" element={<RidesPage type="failed" />} />
        <Route path="/delivery/rides/auto-cancelled" element={<RidesPage type="auto-cancelled" />} />
        <Route path="/delivery/rides/all" element={<RidesPage type="all" />} />

        {/* Taxi */}
        <Route path="/taxi/rides/active" element={<TaxiRidesPage type="active" />} />
        <Route path="/taxi/rides/completed" element={<TaxiRidesPage type="completed" />} />
        <Route path="/taxi/rides/cancelled" element={<TaxiRidesPage type="cancelled" />} />
        <Route path="/taxi/rides/failed" element={<TaxiRidesPage type="failed" />} />
        <Route path="/taxi/rides/auto-cancelled" element={<TaxiRidesPage type="auto-cancelled" />} />
        <Route path="/taxi/rides/all" element={<TaxiRidesPage type="all" />} />

        {/* Setup */}
        <Route path="/setup/countries" element={<CountriesPage />} />
        <Route path="/setup/documents" element={<DocumentsPage />} />
        <Route path="/setup/services" element={<ServicesPage />} />
        <Route path="/setup/zones" element={<ZonesPage />} />
        <Route path="/setup/banners" element={<BannersPage />} />
        <Route path="/setup/weight-units" element={<WeightUnitsPage />} />
        <Route path="/setup/map-markers" element={<MapMarkersPage />} />
        <Route path="/setup/pricing-params" element={<PricingParamsPage />} />
        <Route path="/setup/pricecards" element={<PriceCardsPage />} />
        <Route path="/setup/promo-codes" element={<PromoCodesPage />} />
        <Route path="/setup/database" element={<DatabaseSetupPage />} />

        {/* Dispatch */}
        <Route path="/dispatch/manual" element={<ManualDispatchPage />} />

        {/* Support */}
        <Route path="/support/sos" element={<SosPage />} />
        <Route path="/support/sos-requests" element={<SosRequestsPage />} />
        <Route path="/support/customer-service" element={<CustomerServicePage />} />

        {/* Content */}
        <Route path="/content/pages" element={<PagesPage />} />
        <Route path="/content/cms" element={<CmsPage />} />
        <Route path="/content/app-strings" element={<AppStringsPage />} />
        <Route path="/content/app-strings-v2" element={<AppStringsV2Page />} />
        <Route path="/content/admin-strings" element={<AdminStringsPage />} />
        <Route path="/content/payment-options" element={<PaymentOptionsPage />} />
        <Route path="/content/promotions" element={<PromotionsPage />} />
        <Route path="/content/wallet-recharge" element={<WalletRechargePage />} />

        {/* Transactions */}
        <Route path="/transactions/cashout" element={<CashoutPage />} />
        <Route path="/transactions/mobile-money-test" element={<MobileMoneyTestPage />} />

        {/* Settings */}
        <Route path="/settings/admins" element={<AdminsPage />} />
        <Route path="/settings/roles" element={<RolesPage />} />
        <Route path="/settings/general" element={<GeneralSettingsPage />} />
        <Route path="/settings/booking" element={<BookingConfigPage />} />
        <Route path="/settings/driver" element={<DriverConfigPage />} />
        <Route path="/settings/email" element={<EmailConfigPage />} />
        <Route path="/settings/email-template" element={<EmailTemplatePage />} />
        <Route path="/settings/service-type" element={<ServiceTypePage />} />
        <Route path="/settings/navigation-drawer" element={<NavigationDrawerPage />} />
        <Route path="/settings/app-url" element={<AppUrlPage />} />
        <Route path="/settings/push-notifications" element={<PushNotificationsPage />} />
        <Route path="/settings/cancel-reasons" element={<CancelReasonsPage />} />
        <Route path="/settings/payment-method" element={<PaymentMethodPage />} />

        {/* Reports */}
        <Route path="/reports" element={<ReportsLayout />}>
          <Route index element={<Navigate to="/reports/financial" replace />} />
          <Route path="financial"   element={<FinancialReportPage />} />
          <Route path="operations"  element={<OperationsReportPage />} />
          <Route path="drivers"     element={<DriversReportPage />} />
          <Route path="live"        element={<LiveDashboardPage />} />
        </Route>

        {/* New Features */}
        <Route path="/reports/analytics" element={<AnalyticsPage />} />
        <Route path="/setup/scheduled-rides" element={<ScheduledRidesPage />} />
        <Route path="/drivers/bonuses" element={<DriverBonusesPage />} />

        {/* World-Class Features — TIER 1 */}
        <Route path="/tracking/realtime" element={<RealtimeTrackingPage />} />
        <Route path="/chat/inbox" element={<InAppChatPage />} />
        <Route path="/ratings/advanced" element={<AdvancedRatingsPage />} />
        <Route path="/delivery/proof" element={<DeliveryProofPage />} />

        {/* World-Class Features — TIER 2 */}
        <Route path="/corporate" element={<CorporatePage />} />
        <Route path="/bookings/advanced" element={<AdvancedBookingsPage />} />
        <Route path="/rides/multi-stop" element={<MultiStopPage />} />
        <Route path="/dispatch/ai-v2" element={<AIDispatchV2Page />} />

        {/* World-Class Features — TIER 3 */}
        <Route path="/analytics/advanced" element={<AdvancedAnalyticsPage />} />
        <Route path="/finance/tips-payout" element={<TipsPayoutPage />} />
        <Route path="/safety/ridecheck" element={<RideCheckPage />} />
        <Route path="/drivers/premium" element={<DriverPremiumPage />} />

        {/* World-Class Features — TIER 4 */}
        <Route path="/super-app" element={<SuperAppPage />} />
        <Route path="/api/public" element={<PublicAPIPage />} />

        {/* World-Class Features — TIER 5 */}
        <Route path="/settings/feature-flags" element={<FeatureFlagsPage />} />
        <Route path="/notifications/smart" element={<SmartNotificationsPage />} />
        <Route path="/settings/design-system" element={<DarkModePreviewPage />} />

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
    
    {/* Chatbot IA LiviGo */}
    <AIChatWidget />
    </>
  )
}
