import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { MotionConfig } from 'motion/react'
import { GOOGLE_CLIENT_ID } from './lib/env'
import GuestOnly from './components/auth/GuestOnly'
import ReportProvider from './components/report/ReportProvider'
import ThemeProvider from './components/ThemeProvider'
import { PageLoader } from './components/ui/KiffLoader'

// Découpage du code par route : chaque page est chargée à la demande.
const Landing = lazy(() => import('./pages/Landing'))
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const AppShell = lazy(() => import('./components/app/AppShell'))
const Home = lazy(() => import('./pages/Home'))
const Friends = lazy(() => import('./pages/Friends'))
const Loops = lazy(() => import('./pages/Loops'))
const Events = lazy(() => import('./pages/Events'))
const Photos = lazy(() => import('./pages/Photos'))
const Profile = lazy(() => import('./pages/Profile'))
const MemberProfile = lazy(() => import('./pages/MemberProfile'))
const Messages = lazy(() => import('./pages/Messages'))
const Settings = lazy(() => import('./pages/Settings'))
const Discover = lazy(() => import('./pages/Discover'))
const Business = lazy(() => import('./pages/Business'))
const BusinessDiscussion = lazy(() => import('./pages/BusinessDiscussion'))
const NotFound = lazy(() => import('./pages/NotFound'))

function PageFallback() {
  return <PageLoader fullScreen />
}

export default function App() {
  const routes = (
    <BrowserRouter>
      {/* Signalements (compte, contenu, problème) disponibles sur toutes les pages via useReport(). */}
      <ReportProvider>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            {/* Déjà connecté sur cet appareil : directement dans l'application. */}
            <Route path="/" element={<GuestOnly><Landing /></GuestOnly>} />
            <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
            <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
            <Route path="/forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />
            {/* Lien reçu par email : ouvert même si une session est active sur cet appareil. */}
            <Route path="/reset-password" element={<ResetPassword />} />
            {/* Pages connectées : cadre commun (en-tête, navigation, colonnes). */}
            <Route element={<AppShell />}>
              <Route path="/home" element={<Home />} />
              <Route path="/amis" element={<Friends />} />
              <Route path="/loops" element={<Loops />} />
              <Route path="/evenements" element={<Events />} />
              <Route path="/photos" element={<Photos />} />
              <Route path="/parametres" element={<Settings />} />
              {/* Entreprises et services : suggestions, carte, page, discussion avec la page. */}
              <Route path="/decouvrir" element={<Discover />} />
              <Route path="/decouvrir/:id" element={<Business />} />
              <Route path="/decouvrir/:id/discussion" element={<BusinessDiscussion />} />
              <Route path="/decouvrir/:id/discussion/:customerId" element={<BusinessDiscussion />} />
              <Route path="/profil" element={<Profile />} />
              <Route path="/profil/:handle" element={<MemberProfile />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/messages/:userId" element={<Messages />} />
              <Route path="/messages/groupe/:groupId" element={<Messages />} />
              {/* Ancienne adresse de premier passage : redirige vers le profil. */}
              <Route path="/onboarding" element={<Navigate to="/profil" replace />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ReportProvider>
    </BrowserRouter>
  )

  return (
    // Mode clair / sombre disponible partout via useTheme().
    <ThemeProvider>
      {/* Les animations Motion respectent prefers-reduced-motion. */}
      <MotionConfig reducedMotion="user">
        {/* Le fournisseur Google n'est monté que si le client ID est configuré. */}
        {GOOGLE_CLIENT_ID ? <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>{routes}</GoogleOAuthProvider> : routes}
      </MotionConfig>
    </ThemeProvider>
  )
}
