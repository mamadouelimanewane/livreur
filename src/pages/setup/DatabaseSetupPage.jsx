import PageLayout from '../../components/PageLayout'

export default function DatabaseSetupPage() {
  return (
    <PageLayout title="Configuration Base de Données">
      <div className="p-6 bg-white rounded-lg shadow">
        <h2 className="text-xl font-semibold mb-4">Configuration de la base de données</h2>
        <p className="text-gray-500">Cette section permet de configurer la connexion Supabase et les paramètres de la base de données.</p>
        <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded">
          <p className="text-sm text-blue-700">
            Configurez vos variables d'environnement <code className="font-mono">VITE_SUPABASE_URL</code> et <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> dans le fichier <code className="font-mono">.env</code>.
          </p>
        </div>
      </div>
    </PageLayout>
  )
}
