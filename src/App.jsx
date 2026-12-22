import { Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Menu from './Components/Menu/Menu';
import Footer from './Components/Footer/Footer';
import ContactUs from './Components/ContactUs/ContactUs';
import ErrorBoundary from './ErrorBoundary';
import { useNoIndex } from './useSeo';
import { lazyWithRetry } from './lazyWithRetry';
import { ROUTE_IMPORTS, preloadAllRoutes } from './routePreload';

const Home = lazyWithRetry(ROUTE_IMPORTS.home);
const LogIn = lazyWithRetry(ROUTE_IMPORTS.login);
const AllProductList = lazyWithRetry(ROUTE_IMPORTS.products);
const Cart = lazyWithRetry(ROUTE_IMPORTS.cart);
const Profile = lazyWithRetry(ROUTE_IMPORTS.profile);
const AdminPanel = lazyWithRetry(ROUTE_IMPORTS.admin);
const ProductDeatelse = lazyWithRetry(ROUTE_IMPORTS.product);
const ArticleDeatelse = lazyWithRetry(ROUTE_IMPORTS.article);
const VerifyInvoice = lazyWithRetry(ROUTE_IMPORTS.verifyInvoice);
const CategoriesPage = lazyWithRetry(ROUTE_IMPORTS.categories);
const SectionAmazing = lazyWithRetry(ROUTE_IMPORTS.amazing);
const SectionPopular = lazyWithRetry(ROUTE_IMPORTS.popular);
const SectionTrending = lazyWithRetry(ROUTE_IMPORTS.trending);
const SectionBestSeller = lazyWithRetry(ROUTE_IMPORTS.bestSeller);

// ContactUs به‌صورت مستقیم import شده و نیازی به lazy ندارد


function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

function App() {
  const location = useLocation();
  const path = location.pathname.toLowerCase();

  // پیش‌بارگذاری تنبل صفحه‌ها در زمان بیکاری برای جابه‌جایی فوری
  useEffect(() => {
    preloadAllRoutes();
  }, []);

  // صفحات بدون هدر و فوتر (ورود و پنل ادمین)
  const barePaths = ['/login', '/admin'];
  const hideChrome = barePaths.some((p) => path.startsWith(p));

  const isCart = path === '/cart';

  // صفحه‌های خصوصی نباید در گوگل ایندکس شوند
  const isPrivate = ['/cart', '/profile', '/login', '/adminpannel'].some((p) => path.startsWith(p));
  useNoIndex(isPrivate);

  return (
    <>
      <ScrollToTop />
      {!hideChrome && <Menu isCart={isCart} />}

      <ErrorBoundary resetKey={location.pathname}>
      <Routes>
        <Route
          path="/"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <Home />
            </Suspense>
          }
        />
        <Route
          path="/LogIn/SinUp"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <LogIn />
            </Suspense>
          }
        />
        <Route
          path="/login"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <LogIn />
            </Suspense>
          }
        />
        <Route
          path="/LogIn"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <LogIn />
            </Suspense>
          }
        />
        <Route
          path="/AllProductList"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <AllProductList />
            </Suspense>
          }
        />
        <Route
          path="/products"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <AllProductList />
            </Suspense>
          }
        />
        <Route
          path="/Products"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <AllProductList />
            </Suspense>
          }
        />
        <Route
          path="/Sections/Amazing"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <SectionAmazing />
            </Suspense>
          }
        />
        <Route
          path="/Sections/Popular"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <SectionPopular />
            </Suspense>
          }
        />
        <Route
          path="/Sections/Trending"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <SectionTrending />
            </Suspense>
          }
        />
        <Route
          path="/Sections/BestSeller"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <SectionBestSeller />
            </Suspense>
          }
        />
        <Route
          path="/Categories"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <CategoriesPage />
            </Suspense>
          }
        />
        <Route
          path="/Catagoryes"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <CategoriesPage />
            </Suspense>
          }
        />
        <Route
          path="/Cart"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <Cart />
            </Suspense>
          }
        />
        <Route
          path="/Profile"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <Profile />
            </Suspense>
          }
        />
        <Route
          path="/AdminPannel"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <AdminPanel />
            </Suspense>
          }
        />
        <Route
          path="/admin"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <AdminPanel />
            </Suspense>
          }
        />
        <Route
          path="/Admin"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <AdminPanel />
            </Suspense>
          }
        />
        <Route
          path="/Product/:id"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <ProductDeatelse />
            </Suspense>
          }
        />
        <Route
          path="/Article/:id"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <ArticleDeatelse />
            </Suspense>
          }
        />
        <Route
          path="/ContactUs"
          element={<ContactUs />}
        />
        <Route
          path="/contact"
          element={<ContactUs />}
        />
        <Route
          path="/Contact"
          element={<ContactUs />}
        />
        <Route
          path="/VerifyInvoice/:code"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <VerifyInvoice />
            </Suspense>
          }
        />
        <Route
          path="/VerifyInvoice"
          element={
            <Suspense fallback={<div className="page-loader" />}>
              <VerifyInvoice />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </ErrorBoundary>

      {!hideChrome && <Footer isCart={isCart} />}
    </>
  );
}

export default App;
