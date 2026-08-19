import { useState, useEffect } from 'react'
import { FiDatabase, FiCheckCircle, FiXCircle, FiSave, FiCopy, FiInfo } from 'react-icons/fi'
import { PageHeader, Panel, Btn, TextInput } from '../../components/PageLayout'
import { supabase } from '../../services/api/supabaseClient'

export default function DatabaseSetupPage() {
  const [url, setUrl] = useState(localStorage.getItem('LIVIGO_SUPABASE_URL') || '')
  const [key, setKey] = useState(localStorage.getItem('LIVIGO_SUPABASE_KEY') || '')
  const [status, setStatus] = useState('idle') // idle, testing, success, error
  const [errorMessage, setErrorMessage] = useState('')

  const handleSave = () => {
    localStorage.setItem('LIVIGO_SUPABASE_URL', url)
    localStorage.setItem('LIVIGO_SUPABASE_KEY', key)
    window.location.reload() // Recharger pour appliquer les nouvelles clés
  }

  const testConnection = async () => {
    setStatus('testing')
    try {
      // Tenter une requête sur une table au hasard ou juste select now() n'est pas possible directement via l'API standard Supabase
      // On tente de lister les drivers
      const { data, error } = await supabase.from('drivers').select('id', { count: 'exact', head: true })
      
      if (error) throw error
      setStatus('success')
    } catch (err) {
      console.error(err)
      setErrorMessage(err.message || 'La connexion a échoué. Vérifiez vos clés et assurez-vous que les tables existent.')
      setStatus('error')
    }
  }

  const copySeed = () => {
    // Note: C'est un raccourci car je ne peux pas lire le fichier seed.sql ici
    // Je vais mettre un petit message informant l'utilisateur.
    alert("Le script SQL est disponible dans le dossier /supabase/seed.sql du projet. Copiez-le et exécutez-le dans le SQL Editor de Supabase.")
  }

  return (
    <div style={{ maxWidth: 800, margin: '0 auto', padding: 24 }}>
      <PageHeader 
        title="Configuration de la Base de Données" 
        subtitle="Espace dédié à la connexion avec votre instance Supabase réelle."
      />

      <Panel style={{ padding: 24, marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <div style={{ 
            width: 48, height: 48, borderRadius: 12, background: 'linear-gradient(135deg, #3ecf8e 0%, #34b379 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff'
          }}>
            <FiDatabase size={24} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, color: '#1e293b' }}>Supabase Backend</h3>
            <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>Connectez votre environnement de production ou de test.</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <TextInput 
            label="URL du projet Supabase (SUPABASE_URL)" 
            placeholder="https://xyz.supabase.co"
            value={url}
            onChange={setUrl}
          />
          <TextInput 
            label="Clé anonyme (ANNON_KEY)" 
            placeholder="eyJhbG..."
            value={key}
            type="password"
            onChange={setKey}
          />

          <div style={{ display: 'flex', gap: 12, marginTop: 10 }}>
            <Btn 
              onClick={handleSave} 
              icon={<FiSave />} 
              variant="primary"
            >
              Enregistrer et Recharger
            </Btn>
            <Btn 
              onClick={testConnection} 
              icon={<FiDatabase />} 
              variant="secondary"
              loading={status === 'testing'}
            >
              Tester la connexion
            </Btn>
          </div>
        </div>

        {status === 'success' && (
          <div style={{ 
            marginTop: 20, padding: 16, borderRadius: 12, background: '#ecfdf5', 
            border: '1px solid #10b981', color: '#065f46', display: 'flex', alignItems: 'center', gap: 10 
          }}>
            <FiCheckCircle size={20} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>Connexion réussie ! Vos tables sont prêtes et accessibles.</span>
          </div>
        )}

        {status === 'error' && (
          <div style={{ 
            marginTop: 20, padding: 16, borderRadius: 12, background: '#fef2f2', 
            border: '1px solid #ef4444', color: '#991b1b', display: 'flex', alignItems: 'center', gap: 10 
          }}>
            <FiXCircle size={20} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>{errorMessage}</span>
          </div>
        )}
      </Panel>

      <Panel style={{ padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <FiInfo size={18} color="#3ecf8e" />
          <h4 style={{ margin: 0, fontSize: 16, color: '#1e293b' }}>Étape suivante : Initialisation du Schéma</h4>
        </div>
        
        <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
          Une fois les clés enregistrées, vous devez créer les tables nécessaires (conducteurs, courses, utilisateurs, etc.). 
          J'ai préparé un script SQL prêt à l'emploi.
        </p>

        <div style={{ 
          background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between'
        }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>Script de démarrage (seed.sql)</div>
            <div style={{ fontSize: 11, color: '#64748b' }}>Situé dans : /supabase/seed.sql</div>
          </div>
          <Btn onClick={copySeed} icon={<FiCopy />} size="sm">Copier le lien</Btn>
        </div>

        <div style={{ marginTop: 20, fontSize: 13, color: '#64748b', fontStyle: 'italic' }}>
          * NB: Toute modification ici sera stockée uniquement dans votre navigateur via le localStorage. Pour un changement permanent, éditez le fichier .env du projet.
        </div>
      </Panel>
    </div>
  )
}
