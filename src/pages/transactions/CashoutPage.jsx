import { useEffect, useState } from 'react'
import { FiDollarSign, FiDownload, FiCheck, FiX, FiEye } from 'react-icons/fi'
import { PageHeader, Btn, FilterBar, Select, TextInput, Badge } from '../../components/PageLayout'
import { getCashoutRequests, updateCashoutStatus } from '../../services/api/cashoutService'

const statusStyle = {
  'En attente': { color: '#ffb64d', bg: '#fff8ee' },
  'Approuvé': { color: '#4680ff', bg: '#ebf4ff' },
  'Payé': { color: '#2ed8a3', bg: '#e6faf4' },
  'Rejeté': { color: '#ff5370', bg: '#fff0f3' },
}

export default function CashoutPage() {
  const [cashouts, setCashouts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('Tous statuts')
  const [method, setMethod] = useState('Tous moyens')
  const [search, setSearch] = useState('')

  const loadData = async () => {
    try {
      setLoading(true)
      const data = await getCashoutRequests()
      setCashouts(data)
    } catch (err) {
      setError('Impossible de charger les demandes de retrait.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleApprove = async (id) => {
    if (window.confirm("Approuver cette demande de retrait ?")) {
      try {
        await updateCashoutStatus(id, 'Approuvé', 'Approuvé par admin')
        loadData()
      } catch (err) {
        alert("Erreur: " + err.message)
      }
    }
  }

  const handlePay = async (id) => {
    if (window.confirm("Marquer cette demande comme payée ?")) {
      try {
        await updateCashoutStatus(id, 'Payé', 'Payé par admin')
        loadData()
      } catch (err) {
        alert("Erreur: " + err.message)
      }
    }
  }

  const handleReject = async (id) => {
    const reason = window.prompt("Raison du rejet:")
    if (reason !== null) {
      try {
        await updateCashoutStatus(id, 'Rejeté', reason || 'Rejeté par admin')
        loadData()
      } catch (err) {
        alert("Erreur: " + err.message)
      }
    }
  }

  const sumAmount = (list) => {
    const total = list.reduce((sum, c) => {
      const amt = parseFloat(String(c.amount).replace(/[^0-9]/g, '')) || 0
      return sum + amt
    }, 0)
    return `${total.toLocaleString('fr-FR')} FCFA`
  }

  const filtered = cashouts.filter(c => {
    if (status !== 'Tous statuts' && c.status !== status) return false
    if (method !== 'Tous moyens' && c.method !== method) return false
    if (search && !c.driver.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  return (
    <div>
      <PageHeader title="Demandes de retrait — Conducteur" icon={<FiDollarSign />}>
        <Btn color="#4680ff"><FiDownload size={14} /></Btn>
      </PageHeader>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 16 }}>
        {[
          { label: 'En attente', count: cashouts.filter(c => c.status === 'En attente').length, color: '#ffb64d', total: sumAmount(cashouts.filter(c => c.status === 'En attente')) },
          { label: 'Approuvés', count: cashouts.filter(c => c.status === 'Approuvé').length, color: '#4680ff', total: sumAmount(cashouts.filter(c => c.status === 'Approuvé')) },
          { label: 'Payés', count: cashouts.filter(c => c.status === 'Payé').length, color: '#2ed8a3', total: sumAmount(cashouts.filter(c => c.status === 'Payé')) },
          { label: 'Rejetés', count: cashouts.filter(c => c.status === 'Rejeté').length, color: '#ff5370', total: sumAmount(cashouts.filter(c => c.status === 'Rejeté')) },
        ].map((s, i) => (
          <div key={i} style={{ background: '#fff', borderRadius: 8, padding: '12px 16px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>{s.count}</div>
                <div style={{ fontSize: 11, color: '#a0aec0' }}>{s.label}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#2d3748' }}>{s.total}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <FilterBar>
        <Select value={status} onChange={e => setStatus(e.target.value)} options={['Tous statuts', 'En attente', 'Approuvé', 'Payé', 'Rejeté']} />
        <Select value={method} onChange={e => setMethod(e.target.value)} options={['Tous moyens', 'Wave', 'Orange Money', 'Virement bancaire']} />
        <TextInput placeholder="Rechercher un conducteur..." value={search} onChange={e => setSearch(e.target.value)} />
        <Btn color="#4680ff" onClick={loadData}>Actualiser</Btn>
        <Btn outline color="#6c757d" onClick={() => { setStatus('Tous statuts'); setMethod('Tous moyens'); setSearch('') }}>Réinitialiser</Btn>
      </FilterBar>

      <div style={{ background: '#fff', borderRadius: 8, boxShadow: '0 1px 3px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f6f7fb' }}>
                {['S.No', 'ID', 'Conducteur', 'Montant demandé', 'Solde dispo', 'Méthode', 'Compte', 'Date', 'Statut', 'Actions'].map((h, i) => (
                  <th key={i} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#718096', borderBottom: '1px solid #edf2f7', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} style={{ padding: 30, textAlign: 'center', color: '#a0aec0', fontSize: 13 }}>Chargement des demandes de retrait...</td></tr>
              ) : error ? (
                <tr><td colSpan={10} style={{ padding: 30, textAlign: 'center', color: '#c53030', fontSize: 13 }}>{error}</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={10} style={{ padding: 30, textAlign: 'center', color: '#a0aec0', fontSize: 13 }}>Aucune demande disponible</td></tr>
              ) : filtered.map((c, i) => (
                <tr key={c.id} style={{ borderBottom: '1px solid #f7f9fb' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#fafbff'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <td style={{ padding: '10px 14px', fontSize: 13, color: '#718096' }}>{i + 1}</td>
                  <td style={{ padding: '10px 14px' }}><span style={{ color: '#4680ff', fontWeight: 600 }}>{c.id}</span></td>
                  <td style={{ padding: '10px 14px' }}>
                    <div style={{ fontWeight: 600, color: '#2d3748' }}>{c.driver}</div>
                    <div style={{ fontSize: 12, color: '#718096' }}>{c.phone}</div>
                  </td>
                  <td style={{ padding: '10px 14px' }}><strong style={{ color: '#ff5370' }}>{c.amount}</strong></td>
                  <td style={{ padding: '10px 14px', fontSize: 13 }}>{c.balance}</td>
                  <td style={{ padding: '10px 14px', fontSize: 13 }}>{c.method}</td>
                  <td style={{ padding: '10px 14px', fontSize: 12, color: '#718096' }}>{c.account}</td>
                  <td style={{ padding: '10px 14px', fontSize: 12, color: '#718096', whiteSpace: 'nowrap' }}>{c.requestDate}</td>
                  <td style={{ padding: '10px 14px' }}>
                    <Badge color={statusStyle[c.status]?.color || '#718096'} bg={statusStyle[c.status]?.bg || '#f7f9fb'}>{c.status}</Badge>
                  </td>
                  <td style={{ padding: '10px 14px' }}>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      <button style={{ padding: '4px 8px', background: '#4680ff', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }}><FiEye size={12} /></button>
                      {c.status === 'En attente' && (
                        <>
                          <button onClick={() => handleApprove(c.id)} title="Approuver" style={{ padding: '4px 8px', background: '#4680ff', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }}><FiCheck size={12} /></button>
                          <button onClick={() => handleReject(c.id)} title="Rejeter" style={{ padding: '4px 8px', background: '#ff5370', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }}><FiX size={12} /></button>
                        </>
                      )}
                      {c.status === 'Approuvé' && (
                        <button onClick={() => handlePay(c.id)} title="Marquer comme payé" style={{ padding: '4px 8px', background: '#2ed8a3', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}><FiCheck size={12} /> Payer</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ padding: '10px 14px', borderTop: '1px solid #edf2f7', fontSize: 12, color: '#718096' }}>
          Affichage de {filtered.length} demandes
        </div>
      </div>
    </div>
  )
}
