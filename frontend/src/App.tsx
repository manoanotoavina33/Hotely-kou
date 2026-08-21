import { HashRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Chambres from './pages/Chambres';
import Clients from './pages/Clients';
import Reservations from './pages/Reservations';
import Caisse from './pages/Caisse';
import Factures from './pages/Factures';
import Services from './pages/Services';
import Utilisateurs from './pages/Utilisateurs';
import Parametres from './pages/Parametres';

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/chambres" element={<Chambres />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/reservations" element={<Reservations />} />
            <Route path="/caisse" element={<Caisse />} />
            <Route path="/factures" element={<Factures />} />
            <Route path="/services" element={<Services />} />
            <Route path="/utilisateurs" element={<ProtectedRoute adminOnly><Utilisateurs /></ProtectedRoute>} />
            <Route path="/parametres" element={<ProtectedRoute adminOnly><Parametres /></ProtectedRoute>} />
          </Route>
        </Routes>
      </AuthProvider>
    </HashRouter>
  );
}
