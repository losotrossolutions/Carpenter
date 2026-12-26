import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { useAppStore } from '@/store/useAppStore';

export function ProjectCreatePage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const createProject = useAppStore((s) => s.createProject);
  const loading = useAppStore((s) => s.loading.creatingProject);
  const error = useAppStore((s) => s.error);
  const clearError = useAppStore((s) => s.clearError);

  useEffect(() => {
    clearError();
  }, [clearError]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    clearError();
    try {
      const project = await createProject(name.trim());
      navigate(`/project/${project.id}`, { replace: true });
    } catch {
      /* mensaje en store */
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-16">
      <header className="mb-6 flex justify-end gap-4">
        <Link to="/taller" className="text-sm text-accent hover:text-accent-hover">
          Taller
        </Link>
        <Link to="/catalogo" className="text-sm text-accent hover:text-accent-hover">
          Catálogo
        </Link>
        <Link to="/stock" className="text-sm text-accent hover:text-accent-hover">
          Stock
        </Link>
      </header>
      <div className="mb-10 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Nuevo proyecto</h1>
        <p className="mt-2 text-sm text-ink-muted">Asigna un nombre y abre el editor de espacios.</p>
      </div>
      <Card>
        <form onSubmit={submit} className="space-y-6">
          <TextField
            label="Nombre del proyecto"
            name="name"
            autoComplete="off"
            placeholder="Ej. Cocina reforma López"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {error ? (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="w-full" disabled={loading || !name.trim()}>
            {loading ? 'Creando…' : 'Crear y continuar'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
