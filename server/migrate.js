/**
 * Migration + Seed pour Neon PostgreSQL
 * Exécuter une seule fois : node server/migrate.js
 */
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { neon } from '@neondatabase/serverless'

// Supprimer channel_binding=require incompatible avec Node.js
const rawUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
const dbUrl = rawUrl?.replace(/[?&]channel_binding=[^&]*/g, '').replace(/\?$/, '') || rawUrl
const sql = neon(dbUrl)

async function migrate() {
  console.log('🔄 Création des tables...')

  await sql`
    CREATE TABLE IF NOT EXISTS drivers (
      id            TEXT PRIMARY KEY,
      name          TEXT NOT NULL,
      phone         TEXT,
      email         TEXT,
      zone          TEXT,
      vehicle       TEXT,
      vehicle_type  TEXT,
      brand         TEXT,
      plate         TEXT,
      year          INT,
      status        TEXT DEFAULT 'En attente',
      signup_step   TEXT DEFAULT 'complete',
      is_online     BOOLEAN DEFAULT FALSE,
      last_lat      FLOAT,
      last_lng      FLOAT,
      docs          INT DEFAULT 0,
      submitted_date TEXT,
      rejected_date TEXT,
      rejection_reason TEXT,
      rejected_until TEXT,
      rides_count   INT DEFAULT 0,
      total_earnings FLOAT DEFAULT 0,
      rating        FLOAT DEFAULT 5.0,
      acceptance_rate FLOAT DEFAULT 90,
      created_at    TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id             TEXT PRIMARY KEY,
      name           TEXT NOT NULL,
      phone          TEXT,
      email          TEXT,
      country        TEXT DEFAULT 'Sénégal',
      zone           TEXT,
      wallet_balance FLOAT DEFAULT 0,
      services_count INT DEFAULT 0,
      status         TEXT DEFAULT 'Actif',
      created_at     TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS rides (
      id                   TEXT PRIMARY KEY,
      client_name          TEXT,
      user_id              TEXT REFERENCES users(id),
      driver_id            TEXT REFERENCES drivers(id),
      pickup_address       TEXT,
      destination_address  TEXT,
      category             TEXT DEFAULT 'taxi',
      type                 TEXT,
      status               TEXT DEFAULT 'En cours',
      price                FLOAT DEFAULT 0,
      distance_meters      FLOAT DEFAULT 0,
      payment_status       TEXT DEFAULT 'pending',
      notes                TEXT,
      dispatched_by        TEXT,
      rating               INT,
      product              TEXT,
      created_at           TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS cashout_requests (
      id         TEXT PRIMARY KEY,
      driver_id  TEXT REFERENCES drivers(id),
      amount     FLOAT NOT NULL,
      method     TEXT DEFAULT 'Wave',
      status     TEXT DEFAULT 'En attente',
      notes      TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS wallets (
      driver_id  TEXT PRIMARY KEY REFERENCES drivers(id),
      balance    FLOAT DEFAULT 0,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS sos_alerts (
      id         TEXT PRIMARY KEY,
      user_id    TEXT REFERENCES users(id),
      driver_id  TEXT REFERENCES drivers(id),
      ride_id    TEXT REFERENCES rides(id),
      lat        FLOAT,
      lng        FLOAT,
      zone       TEXT,
      resolved   BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS ratings (
      id         TEXT PRIMARY KEY,
      ride_id    TEXT REFERENCES rides(id),
      driver_id  TEXT REFERENCES drivers(id),
      user_id    TEXT REFERENCES users(id),
      score      INT CHECK (score BETWEEN 1 AND 5),
      comment    TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id         TEXT PRIMARY KEY,
      admin_id   TEXT,
      action     TEXT,
      entity     TEXT,
      entity_id  TEXT,
      details    TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS admins (
      id         TEXT PRIMARY KEY,
      email      TEXT UNIQUE NOT NULL,
      password   TEXT NOT NULL,
      name       TEXT,
      role       TEXT DEFAULT 'admin',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `

  console.log('✅ Tables créées.')
  console.log('🌱 Insertion des données de démo...')

  // Colonnes d'authentification (mots de passe hachés)
  await sql`ALTER TABLE admins  ADD COLUMN IF NOT EXISTS password TEXT`
  await sql`ALTER TABLE users   ADD COLUMN IF NOT EXISTS password TEXT`
  await sql`ALTER TABLE drivers ADD COLUMN IF NOT EXISTS password TEXT`

  // Admins
  await sql`
    INSERT INTO admins (id, email, password, name, role) VALUES
      ('ADM-001', 'admin@livigo.sn',   'admin123',   'Administrateur LiviGo', 'superadmin'),
      ('ADM-002', 'manager@livigo.sn', 'manager123', 'Manager Opérations',    'admin'),
      ('ADM-003', 'support@livigo.sn', 'support123', 'Équipe Support',        'support')
    ON CONFLICT (id) DO NOTHING
  `

  // Hachage des mots de passe de démonstration encore stockés en clair.
  // Idempotent : ne touche que les comptes de démo dont le mot de passe n'est pas déjà un hachage bcrypt.
  for (const [email, clear] of [
    ['admin@livigo.sn',   'admin123'],
    ['manager@livigo.sn', 'manager123'],
    ['support@livigo.sn', 'support123'],
  ]) {
    const hash = await bcrypt.hash(clear, 10)
    await sql`UPDATE admins SET password = ${hash} WHERE email = ${email} AND password NOT LIKE '$2%'`
  }

  // Conducteurs
  await sql`
    INSERT INTO drivers (id, name, phone, email, zone, vehicle, vehicle_type, brand, plate, year, status, signup_step, is_online, last_lat, last_lng, docs, rides_count, total_earnings, rating, acceptance_rate) VALUES
      ('DRV-001', 'Oumar Sall',       '+221 77 100 22 33', 'oumar.sall@gmail.com',       'Dakar Centre',        'Moto',    'Moto',    'Yamaha',  'DK-1234-AB', 2021, 'Approuvé',    'complete', true,  14.6937, -17.4441, 5, 48, 24500, 4.8, 88),
      ('DRV-002', 'Cheikh Fall',      '+221 76 200 33 44', 'cheikh.fall@yahoo.fr',        'Plateau',             'Voiture', 'Voiture', 'Toyota',  'DK-5678-CD', 2019, 'En attente',  'complete', false, 14.6892, -17.4384, 4, 32, 16200, 4.5, 72),
      ('DRV-003', 'Ibrahima Ba',      '+221 70 300 44 55', 'ibrahima.ba@gmail.com',       'Parcelles Assainies', 'Moto',    'Moto',    'Honda',   'DK-9012-EF', 2022, 'Approuvé',    'complete', true,  14.7012, -17.4556, 5, 61, 30750, 4.9, 95),
      ('DRV-004', 'Seydou Diop',      '+221 77 400 55 66', 'seydou.diop@gmail.com',       'Guédiawaye',          'Vélo',    'Vélo',    '-',       '-',          2023, 'Rejeté',      'complete', false, 14.7156, -17.4473, 2, 14,  5600, 4.2, 65),
      ('DRV-005', 'Abdoulaye Mbaye',  '+221 76 500 66 77', 'abdoulaye.mbaye@outlook.com', 'Dakar Sud',           'Voiture', 'Voiture', 'Renault', 'DK-3456-GH', 2020, 'Approuvé',    'complete', true,  14.6821, -17.4625, 5, 27, 13500, 4.6, 79),
      ('DRV-006', 'Aminata Faye',     '+221 70 600 77 88', 'aminata.faye@gmail.com',      'Almadies',            'Moto',    'Moto',    'Suzuki',  'DK-7890-IJ', 2021, 'Approuvé',    'complete', false, 14.7289, -17.5067, 5, 39, 19800, 4.7, 91),
      ('DRV-007', 'Mamadou Diallo',   '+221 77 700 88 99', 'm.diallo@gmail.com',          'Parcelles',           'Moto',    'Moto',    'Yamaha',  'DK-2345-KL', 2022, 'Approuvé',    'complete', true,  14.7089, -17.4487, 5, 35, 17500, 4.7, 87),
      ('DRV-008', 'Fatou Diop',       '+221 76 800 99 00', 'fatou.diop@yahoo.fr',         'Dakar Centre',        'Voiture', 'Voiture', 'Peugeot', 'DK-6789-MN', 2018, 'En attente',  'complete', false, 14.6956, -17.4486, 3,  0,     0, 5.0, 100),
      ('DRV-009', 'Pape Ndiaye',      '+221 70 900 00 11', 'pape.ndiaye@gmail.com',       'Rufisque',            'Moto',    'Moto',    'Honda',   'DK-0123-OP', 2020, 'Approuvé',    'complete', false, 14.7141, -17.2764, 5, 22, 11000, 4.4, 76),
      ('DRV-010', 'Khadija Ndiaye',   '+221 77 555 11 22', 'khadija.ndiaye@gmail.com',    'Dakar Centre',        'Moto',    'Moto',    'Bajaj',   'DK-4567-QR', 2021, 'En attente',  'basic',    false, 14.6921, -17.4445, 3,  0,     0, 5.0, 100),
      ('DRV-011', 'Lamine Traoré',    '+221 76 666 22 33', 'lamine.traore@yahoo.fr',      'Plateau',             'Voiture', 'Voiture', 'Hyundai', 'DK-8901-ST', 2021, 'En attente',  'basic',    false, 14.6895, -17.4408, 5,  0,     0, 5.0, 100),
      ('DRV-012', 'Rokhaya Faye',     '+221 70 777 33 44', 'rokhaya.faye@gmail.com',      'Thiès',               'Moto',    'Moto',    'TVS',     'DK-2345-UV', 2022, 'En attente',  'basic',    false, 14.7897, -16.9256, 4,  0,     0, 5.0, 100),
      ('DRV-013', 'Demba Sow',        '+221 77 888 11 22', 'demba.sow@gmail.com',         'Dakar',               'Moto',    'Moto',    'Yamaha',  'DK-6789-WX', 2019, 'Rejeté',      'complete', false, 14.6928, -17.4467, 2,  8,  4000, 3.8, 55),
      ('DRV-014', 'Yaye Mbodj',       '+221 77 010 11 22', 'm.bodj@gmail.com',            'Dakar',               'Moto',    'Moto',    'Honda',   'DK-0123-YZ', 2020, 'Rejeté',      'complete', false, 14.6928, -17.4467, 3,  5,  2500, 4.0, 60),
      ('DRV-015', 'Alioune Dione',    '+221 76 020 22 33', 'alioune.dione@yahoo.fr',      'Saint-Louis',         'Voiture', 'Voiture', 'Dacia',   'DK-4567-AB', 2021, 'Rejeté_Temp', 'complete', false, 16.0179, -16.4896, 2,  3,  1500, 3.5, 50)
    ON CONFLICT (id) DO NOTHING
  `

  // Utilisateurs
  await sql`
    INSERT INTO users (id, name, phone, email, country, zone, wallet_balance, services_count, status) VALUES
      ('USR-001', 'Fatou Diallo',  '+221 77 123 45 67', 'fatou.diallo@gmail.com',    'Sénégal', 'Dakar',        5200,  12, 'Actif'),
      ('USR-002', 'Moussa Ndiaye', '+221 76 234 56 78', 'moussa.ndiaye@outlook.com', 'Sénégal', 'Thiès',        1800,   7, 'Actif'),
      ('USR-003', 'Aminata Koné',  '+221 70 345 67 89', 'aminata.kone@yahoo.fr',     'Sénégal', 'Dakar',           0,   3, 'Inactif'),
      ('USR-004', 'Ibrahim Touré', '+221 77 456 78 90', 'ibrahim.toure@gmail.com',   'Sénégal', 'Saint-Louis', 12500,  21, 'Actif'),
      ('USR-005', 'Mariama Balde', '+221 76 567 89 01', 'mariama.balde@gmail.com',   'Sénégal', 'Dakar',        3100,   5, 'Actif'),
      ('USR-006', 'Ndeye Sarr',    '+221 77 678 90 12', 'ndeye.sarr@gmail.com',      'Sénégal', 'Dakar Centre', 4200,   8, 'Actif'),
      ('USR-007', 'Pape Diallo',   '+221 70 789 01 23', 'pape.diallo@gmail.com',     'Sénégal', 'Plateau',       700,   4, 'Actif'),
      ('USR-008', 'Binta Sylla',   '+221 77 890 12 34', 'binta.sylla@yahoo.fr',      'Sénégal', 'Almadies',     2400,   6, 'Actif'),
      ('USR-009', 'Cheikh Sarr',   '+221 76 901 23 45', 'cheikh.sarr@gmail.com',     'Sénégal', 'Guédiawaye',    350,   2, 'Actif'),
      ('USR-010', 'Astou Dieye',   '+221 70 012 34 56', 'astou.dieye@gmail.com',     'Sénégal', 'Parcelles',    8900,  15, 'Actif')
    ON CONFLICT (id) DO NOTHING
  `

  // Comptes de démonstration sans mot de passe : on leur en attribue un (haché),
  // sinon ils ne peuvent pas se connecter via /api/auth/login-user|login-driver.
  {
    const demoHash = await bcrypt.hash('demo123', 10)
    await sql`UPDATE users   SET password = ${demoHash} WHERE password IS NULL`
    await sql`UPDATE drivers SET password = ${demoHash} WHERE password IS NULL`
  }

  // Courses
  await sql`
    INSERT INTO rides (id, client_name, user_id, driver_id, pickup_address, destination_address, category, type, status, price, distance_meters, payment_status, rating, product) VALUES
      ('TX-4401', 'Fatou Diallo',  'USR-001', 'DRV-001', 'Dakar Plateau, Rue Félix Eboué', 'Ouakam, Cité Avion',           'taxi',     'Moto Taxi',     'Terminée',     1500,  5200, 'paid',     5, NULL),
      ('TX-4402', 'Moussa Ndiaye', 'USR-002', 'DRV-003', 'Aéroport LSS',                   'Dakar Centre',                  'taxi',     'Moto Taxi',     'Terminée',     3200, 12300, 'paid',     4, NULL),
      ('TX-4403', 'Aminata Koné',  'USR-003', NULL,       'Guédiawaye',                     'Dakar Centre',                  'taxi',     'Moto Taxi',     'Annulée',      2100,  8100, 'refunded', NULL, NULL),
      ('TX-4404', 'Ibrahim Touré', 'USR-004', 'DRV-005', 'Dakar Sud',                      'Thiès Centre',                  'taxi',     'Taxi Premium',  'Terminée',    15000, 72500, 'paid',     4, NULL),
      ('TX-4405', 'Mariama Balde', 'USR-005', 'DRV-001', 'Plateau, Rue Vincent',           'Rufisque, Rond-point',          'taxi',     'Moto Taxi',     'Terminée',     4500, 18200, 'paid',     5, NULL),
      ('TX-4407', 'Pape Diallo',   'USR-007', 'DRV-003', 'Almadies, ACI',                  'Plateau, Palais',               'taxi',     'Taxi Premium',  'Terminée',     2800,  9500, 'paid',     5, NULL),
      ('TX-4408', 'Binta Sylla',   'USR-008', 'DRV-007', 'Medina, Marché HLM',             'Grand Yoff, Mairie',            'taxi',     'Moto Taxi',     'En cours',     1200,  4800, 'pending',  NULL, NULL),
      ('TX-4409', 'Fatou Diallo',  'USR-001', 'DRV-001', 'Ouakam, Cité Millionnaire',      'Dakar, UCAD',                   'taxi',     'Moto Taxi',     'En cours',     1800,  6200, 'pending',  NULL, NULL),
      ('TX-4410', 'Moussa Ndiaye', 'USR-002', 'DRV-005', 'Plateau, Rue El Hadj Mbaye',     'Parcelles, Cité Avion',         'taxi',     'Moto Taxi',     'Terminée',     1100,  4100, 'paid',     4, NULL),
      ('TX-4411', 'Ibrahim Touré', 'USR-004', 'DRV-003', 'Saint-Louis, Pont Faidherbe',    'Dakar Aéroport',                'taxi',     'Taxi Premium',  'Terminée',    22000, 95000, 'paid',     5, NULL),
      ('TX-4413', 'Cheikh Sarr',   'USR-009', 'DRV-006', 'Almadies, Ngor',                 'Plateau, Indépendance',         'taxi',     'Moto Taxi',     'Terminée',     2200,  8300, 'paid',     4, NULL),
      ('TX-4414', 'Astou Dieye',   'USR-010', 'DRV-001', 'Parcelles, Rue 10',              'Ouakam, Av. Cheikh Anta',       'taxi',     'Moto Taxi',     'Terminée',     1600,  5800, 'paid',     5, NULL),
      ('TX-4415', 'Ndeye Sarr',    'USR-006', 'DRV-003', 'Dakar Centre, Sandaga',          'Guédiawaye, Marché Zinc',       'taxi',     'Moto Taxi',     'Terminée',     2000,  7500, 'paid',     5, NULL),
      ('TX-4417', 'Binta Sylla',   'USR-008', NULL,       'Medina, HLM',                   'Plateau, Pointe E',             'taxi',     'Moto Taxi',     'Échouée',      1300,  4900, 'failed',   NULL, NULL),
      ('TX-4421', 'Astou Dieye',   'USR-010', 'DRV-005', 'Almadies, Ngor Plage',           'Plateau, BRVM',                 'taxi',     'Moto Taxi',     'Terminée',     2500,  9100, 'paid',     5, NULL),
      ('TX-4422', 'Cheikh Sarr',   'USR-009', 'DRV-003', 'Parcelles, Cité Aliou Sow',      'Dakar Centre, Derklé',          'taxi',     'Moto Taxi',     'Terminée',     1300,  4700, 'paid',     4, NULL),
      ('TX-4423', 'Ndeye Sarr',    'USR-006', 'DRV-001', 'Dakar Centre, Rue El Hadj M.',   'Grand Yoff, Résidence',         'taxi',     'Moto Taxi',     'En cours',     1700,  6100, 'pending',  NULL, NULL),
      ('TX-4424', 'Mariama Balde', 'USR-005', 'DRV-007', 'Guédiawaye, SODIDA',             'Plateau, Direction Générale',   'taxi',     'Moto Taxi',     'En cours',     2300,  8700, 'pending',  NULL, NULL),
      ('RD-8820', 'Fatou Diallo',  'USR-001', 'DRV-001', 'Plateau, Dakar',                 'Parcelles Assainies',           'delivery', 'Livraison Express',    'Terminée',  500,  5500, 'paid',     NULL, 'Colis Standard'),
      ('RD-8821', 'Moussa Ndiaye', 'USR-002', 'DRV-003', 'Dakar Centre',                   'Guédiawaye',                    'delivery', 'Livraison Express',    'En cours',  800,  8000, 'pending',  NULL, 'Colis Express'),
      ('RD-8823', 'Ibrahim Touré', 'USR-004', 'DRV-005', 'Plateau',                        'Rufisque',                      'delivery', 'Livraison Express',    'Terminée', 1500, 20000, 'paid',     NULL, 'Grand Colis'),
      ('RD-8826', 'Pape Diallo',   'USR-007', 'DRV-003', 'Almadies',                       'Médina',                        'delivery', 'Livraison Express',    'Terminée', 1200, 12000, 'paid',     NULL, 'Électronique'),
      ('RD-8827', 'Binta Sylla',   'USR-008', 'DRV-007', 'Grand Yoff',                     'Ouakam',                        'delivery', 'Livraison Express',    'Terminée',  700,  7500, 'paid',     NULL, 'Textile'),
      ('RD-8828', 'Fatou Diallo',  'USR-001', 'DRV-005', 'Dakar',                          'Thiès',                         'delivery', 'Colis Express',        'En cours', 2000, 65000, 'pending',  NULL, 'Gros colis'),
      ('RD-8829', 'Astou Dieye',   'USR-010', 'DRV-001', 'Plateau',                        'Liberté 6',                     'delivery', 'Livraison Express',    'Terminée',  600,  6000, 'paid',     NULL, 'Documents'),
      ('RD-8830', 'Cheikh Sarr',   'USR-009', 'DRV-003', 'Parcelles',                      'Dakar Centre',                  'delivery', 'Livraison Express',    'Terminée',  500,  5000, 'paid',     NULL, 'Colis Standard'),
      ('RD-8832', 'Ibrahim Touré', 'USR-004', 'DRV-007', 'Saint-Louis',                    'Dakar Centre',                  'delivery', 'Colis Express',        'En cours', 5000, 95000, 'pending',  NULL, 'Marchandises')
    ON CONFLICT (id) DO NOTHING
  `

  // Cashouts
  await sql`
    INSERT INTO cashout_requests (id, driver_id, amount, method, status, notes) VALUES
      ('CO-001', 'DRV-001', 15000, 'Wave',         'En attente', NULL),
      ('CO-002', 'DRV-003', 20000, 'Orange Money', 'En attente', NULL),
      ('CO-003', 'DRV-005',  8000, 'Wave',         'Payé',       'Transféré le 18/03'),
      ('CO-004', 'DRV-006', 12000, 'Wave',         'Approuvé',   NULL),
      ('CO-005', 'DRV-007',  5000, 'Orange Money', 'Rejeté',     'Solde insuffisant'),
      ('CO-006', 'DRV-001', 10000, 'Wave',         'Payé',       'Transféré le 10/03'),
      ('CO-007', 'DRV-003', 15000, 'Orange Money', 'Payé',       'Transféré le 08/03')
    ON CONFLICT (id) DO NOTHING
  `

  // Alertes SOS
  await sql`
    INSERT INTO sos_alerts (id, user_id, driver_id, ride_id, lat, lng, zone, resolved) VALUES
      ('SOS-001', 'USR-003', NULL,      NULL,       14.6928, -17.4467, 'Dakar Centre', true),
      ('SOS-002', 'USR-007', 'DRV-001', 'TX-4405', 14.7141, -17.2764, 'Rufisque',     true),
      ('SOS-003', 'USR-005', NULL,      NULL,       14.6892, -17.4384, 'Plateau',      false)
    ON CONFLICT (id) DO NOTHING
  `

  // Wallets
  await sql`
    INSERT INTO wallets (driver_id, balance) VALUES
      ('DRV-001', 24500), ('DRV-003', 30750), ('DRV-005', 13500),
      ('DRV-006', 19800), ('DRV-007', 17500), ('DRV-009', 11000)
    ON CONFLICT (driver_id) DO NOTHING
  `

  // Audit logs
  await sql`
    INSERT INTO audit_logs (id, admin_id, action, entity, entity_id, details) VALUES
      ('AL-001', 'admin@livigo.sn', 'APPROVE_DRIVER',  'drivers', 'DRV-001', 'Approbation conducteur Oumar Sall'),
      ('AL-002', 'admin@livigo.sn', 'APPROVE_DRIVER',  'drivers', 'DRV-003', 'Approbation conducteur Ibrahima Ba'),
      ('AL-003', 'admin@livigo.sn', 'REJECT_DRIVER',   'drivers', 'DRV-004', 'Rejet - Documents invalides'),
      ('AL-004', 'admin@livigo.sn', 'MANUAL_DISPATCH', 'rides',   'TX-4407', 'Dispatch manuel vers DRV-003'),
      ('AL-005', 'admin@livigo.sn', 'APPROVE_CASHOUT', 'cashout', 'CO-004',  'Validation retrait 12 000 FCFA - DRV-006')
    ON CONFLICT (id) DO NOTHING
  `

  // Ratings
  await sql`
    INSERT INTO ratings (id, ride_id, driver_id, user_id, score, comment) VALUES
      ('RT-001', 'TX-4401', 'DRV-001', 'USR-001', 5, 'Excellent chauffeur, très ponctuel !'),
      ('RT-002', 'TX-4402', 'DRV-003', 'USR-002', 4, 'Bien, conduite sûre'),
      ('RT-003', 'TX-4404', 'DRV-005', 'USR-004', 4, 'Service correct, ponctuel'),
      ('RT-004', 'TX-4407', 'DRV-003', 'USR-007', 5, 'Très professionnel')
    ON CONFLICT (id) DO NOTHING
  `

  console.log('✅ Migration et seed terminés avec succès !')
  process.exit(0)
}

migrate().catch(err => {
  console.error('❌ Erreur migration:', err.message)
  process.exit(1)
})
