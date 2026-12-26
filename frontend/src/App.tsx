import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BusinessProfilePage } from '@/pages/BusinessProfilePage';
import { CatalogPage } from '@/pages/CatalogPage';
import { IssuedQuotePage } from '@/pages/IssuedQuotePage';
import { ProjectCreatePage } from '@/pages/ProjectCreatePage';
import { ProjectCutLayoutPage } from '@/pages/ProjectCutLayoutPage';
import { ProjectLabelsPage } from '@/pages/ProjectLabelsPage';
import { ProjectPurchaseOrderPage } from '@/pages/ProjectPurchaseOrderPage';
import { ProjectQuotePage } from '@/pages/ProjectQuotePage';
import { ProjectCutListPage } from '@/pages/ProjectCutListPage';
import { ProjectWorkspacePage } from '@/pages/ProjectWorkspacePage';
import { StockPage } from '@/pages/StockPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<ProjectCreatePage />} />
        <Route path="/project/:projectId" element={<ProjectWorkspacePage />} />
        <Route path="/project/:projectId/despiece" element={<ProjectCutListPage />} />
        <Route path="/project/:projectId/corte" element={<ProjectCutLayoutPage />} />
        <Route path="/project/:projectId/etiquetas" element={<ProjectLabelsPage />} />
        <Route path="/project/:projectId/pedido" element={<ProjectPurchaseOrderPage />} />
        <Route path="/project/:projectId/presupuesto" element={<ProjectQuotePage />} />
        <Route path="/presupuestos/:issuedQuoteId" element={<IssuedQuotePage />} />
        <Route path="/taller" element={<BusinessProfilePage />} />
        <Route path="/catalogo" element={<CatalogPage />} />
        <Route path="/stock" element={<StockPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
