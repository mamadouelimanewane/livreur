import { useEffect, useState } from 'react'
import { FiAlertCircle, FiDownload, FiEye, FiCheck } from 'react-icons/fi'
import { PageHeader, Btn, FilterBar, Select, DataTable, Badge } from '../../components/PageLayout'
import { getSosAlerts, resolveSosAlert } from '../../services/api/supportService'

const statusStyle = {
  'Résolu': { color: '#2ed8a3', bg: '#e6faf4' },
  'En cours': { color: '#ffb64d', bg: '#fff8ee' },
  'Nouveau': { color: '#ff5370', bg: '#fff0f3' },
}

const typeStyle = {
  'Accident': { color: '#ff5370', bg: '#fff0f3' },
  'Agression': { color: '#6f42c1', bg: '#f3eeff' },
  'Panne': { color: '#ffb64d', bg: '#fff8ee' },
}

export default function SosRequestsPage() {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('Tous statuts')
  const [type, setType] = useState('Tous types')

  const loadData = async () => {
    try {
      setLoading(true)
      const data = await getSosAlerts()
      setRequests(data)
    } catch (err) {
      setError('Impossible de charger les alertes SOS.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleResolve = async (id) => {
    if (window.confirm("Marquer cette alerte SOS comme résolue ?")) {
      try {
        await resolveSosAlert(id)
        loadData()
      } catch (err) {
        alert("Erreur: " + err.message)
      }
    }
  }

  const filtered = requests.filter(r => {
    if (status !== 'Tous statuts' && r.status !== status) return false
    if (type !== 'Tous types' && r.type !== type) return false
    return true
  })

  const data = filtered.map((r, i) => [
    i + 1,
    <span key={`${r.id}-id`} style={{ color: '#4680ff', fontWeight: 600 }}>{r.id}</span>,
    <div key={`${r.id}-req`}>
      <div style={{ fontWeight: 600, color: '#2d3748' }}>{r.requester}</div>
      <div style={{ fontSize: 12, color: '#718096' }}>{r.phone}</div>
      <Badge color="#6f42c1" bg="#f3eeff" style={{ marginTop: 4 }}>{r.role}</Badge>
    </div>,
    r.location,
    <Badge key={`${r.id}-type`} color={typeStyle[r.type]?.color || '#4680ff'} bg={typeStyle[r.type]?.bg || '#ebf4ff'}>{r.type}</Badge>,
    r.driver,
    r.date,
    <Badge key={`${r.id}-status`} color={statusStyle[r.status]?.color || '#718096'} bg={statusStyle[r.status]?.bg || '#f7f9fb'}>{r.status}</Badge>,
    <div key={`${r.id}-actions`} style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
      <button style={{ padding: '4px 8px', background: '#4680ff', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }}><FiEye size={12} /></button>
      {r.status === 'En cours' && (
        <button onClick={() => handleResolve(r.id)} title="Marquer comme résolu" style={{ padding: '4px 8px', background: '#2ed8a3', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }}><FiCheck size={12} /></button>
      )}
    </div>,
  ])

  return (
    <div>
      <PageHeader title="Demandes SOS" icon={<FiAlertCircle />}>
        <Btn color="#4680ff" onClick={loadData}><FiDownload size={14} /></Btn>
      </PageHeader>

      <div style={{
        display: 'flex',
        gap: 12,
        marginBottom: 16,
        flexWrap: 'wrap',
      }}>
        {[
          { label: 'Total', count: requests.length, color: '#4680ff', bg: '#ebf4ff' },
          { label: 'En cours', count: requests.filter(r => r.status === 'En cours').length, color: '#ffb64d', bg: '#fff8ee' },
          { label: 'Résolus', count: requests.filter(r => r.status === 'Résolu').length, color: '#2ed8a3', bg: '#e6faf4' },
        ].map((s, i) => (
          <div key={i} style={{ background: '#fff', borderRadius: 8, padding: '10px 16px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', display: 'flex', alignItems: 'center', gap: 10 }}>
            <FiAlertCircle color={s.color} size={20} />
            <div>
              <div style={{ fontSize: 11, color: '#a0aec0' }}>{s.label}</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: s.color }}>{s.count}</div>
            </div>
          </div>
        ))}
      </div>

      <FilterBar>
        <Select value={status} onChange={e => setStatus(e.target.value)} options={['Tous statuts', 'En cours', 'Résolu']} />
        <Select value={type} onChange={e => setType(e.target.value)} options={['Tous types', 'Accident', 'Agression', 'Panne']} />
        <Btn color="#4680ff" onClick={loadData}>Actualiser</Btn>
        <Btn outline color="#6c757d" onClick={() => { setStatus('Tous statuts'); setType('Tous types') }}>Réinitialiser</Btn>
      </FilterBar>

      {loading ? (
        <div style={{ background: '#fff', borderRadius: 8, padding: 40, textAlign: 'center', color: '#718096', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
          Chargement des alertes SOS...
        </div>
      ) : error ? (
        <div style={{ background: '#fff0f3', border: '1px solid #ff5370', borderRadius: 8, padding: 16, color: '#c53030' }}>
          {error}
        </div>
      ) : (
        <DataTable
          columns={['S.No', 'ID', 'Demandeur', 'Localisation', 'Type', 'Conducteur', 'Date', 'Statut', 'Actions']}
          data={data}
        />
      )}
    </div>
  )
}
