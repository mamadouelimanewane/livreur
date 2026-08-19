/**
 * LowDB JSON database - persiste les données dans server/data.json
 * Initialisé avec des données de démonstration réelles (Dakar)
 */
import { Low } from 'lowdb'
import { JSONFile } from 'lowdb/node'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { existsSync } from 'fs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_FILE = join(__dirname, 'data.json')

const now = () => new Date().toISOString()
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString()
const hoursAgo = (h) => new Date(Date.now() - h * 3600000).toISOString()
const minsAgo = (m) => new Date(Date.now() - m * 60000).toISOString()

const SEED_DATA = {
  drivers: [
    { id: 'DRV-001', name: 'Oumar Sall',       phone: '+221 77 100 22 33', email: 'oumar.sall@gmail.com',       zone: 'Dakar Centre',        vehicle: 'Moto',    vehicle_type: 'Moto',    brand: 'Yamaha',  plate: 'DK-1234-AB', year: 2021, status: 'Approuvé',   signup_step: 'complete', is_online: true,  last_lat: 14.6937, last_lng: -17.4441, docs: 5, rides_count: 48, total_earnings: 24500, rating: 4.8, acceptance_rate: 88, created_at: daysAgo(45) },
    { id: 'DRV-002', name: 'Cheikh Fall',      phone: '+221 76 200 33 44', email: 'cheikh.fall@yahoo.fr',        zone: 'Plateau',             vehicle: 'Voiture', vehicle_type: 'Voiture', brand: 'Toyota',  plate: 'DK-5678-CD', year: 2019, status: 'En attente', signup_step: 'complete', is_online: false, last_lat: 14.6892, last_lng: -17.4384, docs: 4, rides_count: 32, total_earnings: 16200, rating: 4.5, acceptance_rate: 72, created_at: daysAgo(40) },
    { id: 'DRV-003', name: 'Ibrahima Ba',      phone: '+221 70 300 44 55', email: 'ibrahima.ba@gmail.com',       zone: 'Parcelles Assainies', vehicle: 'Moto',    vehicle_type: 'Moto',    brand: 'Honda',   plate: 'DK-9012-EF', year: 2022, status: 'Approuvé',   signup_step: 'complete', is_online: true,  last_lat: 14.7012, last_lng: -17.4556, docs: 5, rides_count: 61, total_earnings: 30750, rating: 4.9, acceptance_rate: 95, created_at: daysAgo(35) },
    { id: 'DRV-004', name: 'Seydou Diop',      phone: '+221 77 400 55 66', email: 'seydou.diop@gmail.com',       zone: 'Guédiawaye',          vehicle: 'Vélo',    vehicle_type: 'Vélo',    brand: '-',       plate: '-',          year: 2023, status: 'Rejeté',     signup_step: 'complete', is_online: false, last_lat: 14.7156, last_lng: -17.4473, docs: 2, rides_count: 14, total_earnings: 5600,  rating: 4.2, acceptance_rate: 65, rejection_reason: 'Documents invalides', rejected_date: daysAgo(30), created_at: daysAgo(30) },
    { id: 'DRV-005', name: 'Abdoulaye Mbaye',  phone: '+221 76 500 66 77', email: 'abdoulaye.mbaye@outlook.com', zone: 'Dakar Sud',           vehicle: 'Voiture', vehicle_type: 'Voiture', brand: 'Renault', plate: 'DK-3456-GH', year: 2020, status: 'Approuvé',   signup_step: 'complete', is_online: true,  last_lat: 14.6821, last_lng: -17.4625, docs: 5, rides_count: 27, total_earnings: 13500, rating: 4.6, acceptance_rate: 79, created_at: daysAgo(28) },
    { id: 'DRV-006', name: 'Aminata Faye',     phone: '+221 70 600 77 88', email: 'aminata.faye@gmail.com',      zone: 'Almadies',            vehicle: 'Moto',    vehicle_type: 'Moto',    brand: 'Suzuki',  plate: 'DK-7890-IJ', year: 2021, status: 'Approuvé',   signup_step: 'complete', is_online: false, last_lat: 14.7289, last_lng: -17.5067, docs: 5, rides_count: 39, total_earnings: 19800, rating: 4.7, acceptance_rate: 91, created_at: daysAgo(25) },
    { id: 'DRV-007', name: 'Mamadou Diallo',   phone: '+221 77 700 88 99', email: 'm.diallo@gmail.com',          zone: 'Parcelles',           vehicle: 'Moto',    vehicle_type: 'Moto',    brand: 'Yamaha',  plate: 'DK-2345-KL', year: 2022, status: 'Approuvé',   signup_step: 'complete', is_online: true,  last_lat: 14.7089, last_lng: -17.4487, docs: 5, rides_count: 35, total_earnings: 17500, rating: 4.7, acceptance_rate: 87, created_at: daysAgo(22) },
    { id: 'DRV-008', name: 'Fatou Diop',       phone: '+221 76 800 99 00', email: 'fatou.diop@yahoo.fr',         zone: 'Dakar Centre',        vehicle: 'Voiture', vehicle_type: 'Voiture', brand: 'Peugeot', plate: 'DK-6789-MN', year: 2018, status: 'En attente', signup_step: 'complete', is_online: false, last_lat: 14.6956, last_lng: -17.4486, docs: 3, rides_count: 0,  total_earnings: 0,     rating: 5.0, acceptance_rate: 100, submitted_date: daysAgo(20), created_at: daysAgo(20) },
    { id: 'DRV-009', name: 'Pape Ndiaye',      phone: '+221 70 900 00 11', email: 'pape.ndiaye@gmail.com',       zone: 'Rufisque',            vehicle: 'Moto',    vehicle_type: 'Moto',    brand: 'Honda',   plate: 'DK-0123-OP', year: 2020, status: 'Approuvé',   signup_step: 'complete', is_online: false, last_lat: 14.7141, last_lng: -17.2764, docs: 5, rides_count: 22, total_earnings: 11000, rating: 4.4, acceptance_rate: 76, created_at: daysAgo(18) },
    { id: 'DRV-010', name: 'Khadija Ndiaye',   phone: '+221 77 555 11 22', email: 'khadija.ndiaye@gmail.com',    zone: 'Dakar Centre',        vehicle: 'Moto',    vehicle_type: 'Moto',    brand: 'Bajaj',   plate: 'DK-4567-QR', year: 2021, status: 'En attente', signup_step: 'basic',    is_online: false, last_lat: 14.6921, last_lng: -17.4445, docs: 3, rides_count: 0,  total_earnings: 0,     rating: 5.0, acceptance_rate: 100, submitted_date: daysAgo(10), created_at: daysAgo(10) },
    { id: 'DRV-011', name: 'Lamine Traoré',    phone: '+221 76 666 22 33', email: 'lamine.traore@yahoo.fr',      zone: 'Plateau',             vehicle: 'Voiture', vehicle_type: 'Voiture', brand: 'Hyundai', plate: 'DK-8901-ST', year: 2021, status: 'En attente', signup_step: 'basic',    is_online: false, last_lat: 14.6895, last_lng: -17.4408, docs: 5, rides_count: 0,  total_earnings: 0,     rating: 5.0, acceptance_rate: 100, submitted_date: daysAgo(8), created_at: daysAgo(8) },
    { id: 'DRV-012', name: 'Rokhaya Faye',     phone: '+221 70 777 33 44', email: 'rokhaya.faye@gmail.com',      zone: 'Thiès',               vehicle: 'Moto',    vehicle_type: 'Moto',    brand: 'TVS',     plate: 'DK-2345-UV', year: 2022, status: 'En attente', signup_step: 'basic',    is_online: false, last_lat: 14.7897, last_lng: -16.9256, docs: 4, rides_count: 0,  total_earnings: 0,     rating: 5.0, acceptance_rate: 100, submitted_date: daysAgo(5), created_at: daysAgo(5) },
    { id: 'DRV-013', name: 'Demba Sow',        phone: '+221 77 888 11 22', email: 'demba.sow@gmail.com',         zone: 'Dakar',               vehicle: 'Moto',    vehicle_type: 'Moto',    brand: 'Yamaha',  plate: 'DK-6789-WX', year: 2019, status: 'Rejeté',     signup_step: 'complete', is_online: false, last_lat: 14.6928, last_lng: -17.4467, docs: 2, rides_count: 8,  total_earnings: 4000,  rating: 3.8, acceptance_rate: 55, rejection_reason: 'Comportement signalé', rejected_date: daysAgo(25), created_at: daysAgo(25) },
    { id: 'DRV-014', name: 'Yaye Mbodj',       phone: '+221 77 010 11 22', email: 'm.bodj@gmail.com',            zone: 'Dakar',               vehicle: 'Moto',    vehicle_type: 'Moto',    brand: 'Honda',   plate: 'DK-0123-YZ', year: 2020, status: 'Rejeté',     signup_step: 'complete', is_online: false, last_lat: 14.6928, last_lng: -17.4467, docs: 3, rides_count: 5,  total_earnings: 2500,  rating: 4.0, acceptance_rate: 60, rejection_reason: 'Véhicule non conforme', rejected_date: daysAgo(20), created_at: daysAgo(20) },
    { id: 'DRV-015', name: 'Alioune Dione',    phone: '+221 76 020 22 33', email: 'alioune.dione@yahoo.fr',      zone: 'Saint-Louis',         vehicle: 'Voiture', vehicle_type: 'Voiture', brand: 'Dacia',   plate: 'DK-4567-AB', year: 2021, status: 'Rejeté_Temp', signup_step: 'complete', is_online: false, last_lat: 16.0179, last_lng: -16.4896, docs: 2, rides_count: 3, total_earnings: 1500, rating: 3.5, acceptance_rate: 50, rejection_reason: 'Suspension temporaire - infraction', rejected_until: daysAgo(-30), created_at: daysAgo(15) },
  ],

  users: [
    { id: 'USR-001', name: 'Fatou Diallo',   phone: '+221 77 123 45 67', email: 'fatou.diallo@gmail.com',    country: 'Sénégal', zone: 'Dakar',        wallet_balance: 5200,  services_count: 12, status: 'Actif',   created_at: daysAgo(90) },
    { id: 'USR-002', name: 'Moussa Ndiaye',  phone: '+221 76 234 56 78', email: 'moussa.ndiaye@outlook.com', country: 'Sénégal', zone: 'Thiès',        wallet_balance: 1800,  services_count: 7,  status: 'Actif',   created_at: daysAgo(75) },
    { id: 'USR-003', name: 'Aminata Koné',   phone: '+221 70 345 67 89', email: 'aminata.kone@yahoo.fr',     country: 'Sénégal', zone: 'Dakar',        wallet_balance: 0,     services_count: 3,  status: 'Inactif', created_at: daysAgo(60) },
    { id: 'USR-004', name: 'Ibrahim Touré',  phone: '+221 77 456 78 90', email: 'ibrahim.toure@gmail.com',   country: 'Sénégal', zone: 'Saint-Louis',  wallet_balance: 12500, services_count: 21, status: 'Actif',   created_at: daysAgo(45) },
    { id: 'USR-005', name: 'Mariama Balde',  phone: '+221 76 567 89 01', email: 'mariama.balde@gmail.com',   country: 'Sénégal', zone: 'Dakar',        wallet_balance: 3100,  services_count: 5,  status: 'Actif',   created_at: daysAgo(30) },
    { id: 'USR-006', name: 'Ndeye Sarr',     phone: '+221 77 678 90 12', email: 'ndeye.sarr@gmail.com',      country: 'Sénégal', zone: 'Dakar Centre', wallet_balance: 4200,  services_count: 8,  status: 'Actif',   created_at: daysAgo(25) },
    { id: 'USR-007', name: 'Pape Diallo',    phone: '+221 70 789 01 23', email: 'pape.diallo@gmail.com',     country: 'Sénégal', zone: 'Plateau',      wallet_balance: 700,   services_count: 4,  status: 'Actif',   created_at: daysAgo(20) },
    { id: 'USR-008', name: 'Binta Sylla',    phone: '+221 77 890 12 34', email: 'binta.sylla@yahoo.fr',      country: 'Sénégal', zone: 'Almadies',     wallet_balance: 2400,  services_count: 6,  status: 'Actif',   created_at: daysAgo(15) },
    { id: 'USR-009', name: 'Cheikh Sarr',    phone: '+221 76 901 23 45', email: 'cheikh.sarr@gmail.com',     country: 'Sénégal', zone: 'Guédiawaye',   wallet_balance: 350,   services_count: 2,  status: 'Actif',   created_at: daysAgo(10) },
    { id: 'USR-010', name: 'Astou Dieye',    phone: '+221 70 012 34 56', email: 'astou.dieye@gmail.com',     country: 'Sénégal', zone: 'Parcelles',    wallet_balance: 8900,  services_count: 15, status: 'Actif',   created_at: daysAgo(5) },
  ],

  rides: [
    // Courses Taxi
    { id: 'TX-4401', client_name: 'Fatou Diallo',   user_id: 'USR-001', driver_id: 'DRV-001', pickup_address: 'Dakar Plateau, Rue Félix Eboué',   destination_address: 'Ouakam, Cité Avion',            category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 1500,  distance_meters: 5200,  payment_status: 'paid',     rating: 5, created_at: daysAgo(5) },
    { id: 'TX-4402', client_name: 'Moussa Ndiaye',  user_id: 'USR-002', driver_id: 'DRV-003', pickup_address: 'Aéroport LSS',                      destination_address: 'Dakar Centre',                  category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 3200,  distance_meters: 12300, payment_status: 'paid',     rating: 4, created_at: daysAgo(5) },
    { id: 'TX-4403', client_name: 'Aminata Koné',   user_id: 'USR-003', driver_id: null,       pickup_address: 'Guédiawaye',                        destination_address: 'Dakar Centre',                  category: 'taxi',     type: 'Moto Taxi',     status: 'Annulée',      price: 2100,  distance_meters: 8100,  payment_status: 'refunded', rating: null, created_at: daysAgo(5) },
    { id: 'TX-4404', client_name: 'Ibrahim Touré',  user_id: 'USR-004', driver_id: 'DRV-005', pickup_address: 'Dakar Sud',                         destination_address: 'Thiès Centre',                  category: 'taxi',     type: 'Taxi Premium',  status: 'Terminée',     price: 15000, distance_meters: 72500, payment_status: 'paid',     rating: 4, created_at: daysAgo(4) },
    { id: 'TX-4405', client_name: 'Mariama Balde',  user_id: 'USR-005', driver_id: 'DRV-001', pickup_address: 'Plateau, Rue Vincent',              destination_address: 'Rufisque, Rond-point',          category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 4500,  distance_meters: 18200, payment_status: 'paid',     rating: 5, created_at: daysAgo(4) },
    { id: 'TX-4406', client_name: 'Ndeye Sarr',     user_id: 'USR-006', driver_id: null,       pickup_address: 'Parcelles, Marché',                 destination_address: 'Dakar Centre, Sandaga',         category: 'taxi',     type: 'Moto Taxi',     status: 'Auto-annulée', price: 900,   distance_meters: 3400,  payment_status: 'refunded', rating: null, created_at: daysAgo(4) },
    { id: 'TX-4407', client_name: 'Pape Diallo',    user_id: 'USR-007', driver_id: 'DRV-003', pickup_address: 'Almadies, ACI',                     destination_address: 'Plateau, Palais',               category: 'taxi',     type: 'Taxi Premium',  status: 'Terminée',     price: 2800,  distance_meters: 9500,  payment_status: 'paid',     rating: 5, created_at: daysAgo(3) },
    { id: 'TX-4408', client_name: 'Binta Sylla',    user_id: 'USR-008', driver_id: 'DRV-007', pickup_address: 'Medina, Marché HLM',                destination_address: 'Grand Yoff, Mairie',            category: 'taxi',     type: 'Moto Taxi',     status: 'En cours',     price: 1200,  distance_meters: 4800,  payment_status: 'pending',  rating: null, created_at: hoursAgo(1) },
    { id: 'TX-4409', client_name: 'Fatou Diallo',   user_id: 'USR-001', driver_id: 'DRV-001', pickup_address: 'Ouakam, Cité Millionnaire',         destination_address: 'Dakar, UCAD',                   category: 'taxi',     type: 'Moto Taxi',     status: 'En cours',     price: 1800,  distance_meters: 6200,  payment_status: 'pending',  rating: null, created_at: minsAgo(30) },
    { id: 'TX-4410', client_name: 'Moussa Ndiaye',  user_id: 'USR-002', driver_id: 'DRV-005', pickup_address: 'Plateau, Rue El Hadj Mbaye',        destination_address: 'Parcelles, Cité Avion',         category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 1100,  distance_meters: 4100,  payment_status: 'paid',     rating: 4, created_at: daysAgo(2) },
    { id: 'TX-4411', client_name: 'Ibrahim Touré',  user_id: 'USR-004', driver_id: 'DRV-003', pickup_address: 'Saint-Louis, Pont Faidherbe',       destination_address: 'Dakar Aéroport',                category: 'taxi',     type: 'Taxi Premium',  status: 'Terminée',     price: 22000, distance_meters: 95000, payment_status: 'paid',     rating: 5, created_at: daysAgo(2) },
    { id: 'TX-4412', client_name: 'Mariama Balde',  user_id: 'USR-005', driver_id: null,       pickup_address: 'Dakar Sud, Fann',                   destination_address: 'Pikine, Marché',                category: 'taxi',     type: 'Moto Taxi',     status: 'Annulée',      price: 1400,  distance_meters: 5300,  payment_status: 'refunded', rating: null, created_at: daysAgo(3) },
    { id: 'TX-4413', client_name: 'Cheikh Sarr',    user_id: 'USR-009', driver_id: 'DRV-006', pickup_address: 'Almadies, Ngor',                    destination_address: 'Plateau, Indépendance',         category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 2200,  distance_meters: 8300,  payment_status: 'paid',     rating: 4, created_at: daysAgo(1) },
    { id: 'TX-4414', client_name: 'Astou Dieye',    user_id: 'USR-010', driver_id: 'DRV-001', pickup_address: 'Parcelles, Rue 10',                 destination_address: 'Ouakam, Av. Cheikh Anta',       category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 1600,  distance_meters: 5800,  payment_status: 'paid',     rating: 5, created_at: daysAgo(1) },
    { id: 'TX-4415', client_name: 'Ndeye Sarr',     user_id: 'USR-006', driver_id: 'DRV-003', pickup_address: 'Dakar Centre, Sandaga',             destination_address: 'Guédiawaye, Marché Zinc',       category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 2000,  distance_meters: 7500,  payment_status: 'paid',     rating: 5, created_at: daysAgo(7) },
    { id: 'TX-4416', client_name: 'Pape Diallo',    user_id: 'USR-007', driver_id: 'DRV-005', pickup_address: 'Rufisque, Gare',                    destination_address: 'Plateau, Kärcher',              category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 5000,  distance_meters: 20000, payment_status: 'paid',     rating: 3, created_at: daysAgo(7) },
    { id: 'TX-4417', client_name: 'Binta Sylla',    user_id: 'USR-008', driver_id: null,       pickup_address: 'Medina, HLM',                       destination_address: 'Plateau, Pointe E',             category: 'taxi',     type: 'Moto Taxi',     status: 'Échouée',      price: 1300,  distance_meters: 4900,  payment_status: 'failed',   rating: null, created_at: daysAgo(8) },
    { id: 'TX-4418', client_name: 'Fatou Diallo',   user_id: 'USR-001', driver_id: 'DRV-007', pickup_address: 'UCAD, Fann',                        destination_address: 'Almadies, Résidence',           category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 2100,  distance_meters: 8000,  payment_status: 'paid',     rating: 4, created_at: daysAgo(10) },
    { id: 'TX-4419', client_name: 'Moussa Ndiaye',  user_id: 'USR-002', driver_id: 'DRV-001', pickup_address: 'Plateau, Rue Vincens',              destination_address: 'Ouakam, Villa',                 category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 1500,  distance_meters: 5100,  payment_status: 'paid',     rating: 5, created_at: daysAgo(10) },
    { id: 'TX-4420', client_name: 'Ibrahim Touré',  user_id: 'USR-004', driver_id: 'DRV-003', pickup_address: 'Dakar, Stade LSS',                  destination_address: 'Pikine, Terminus',              category: 'taxi',     type: 'Moto Taxi',     status: 'Annulée',      price: 1800,  distance_meters: 6500,  payment_status: 'refunded', rating: null, created_at: daysAgo(12) },
    { id: 'TX-4421', client_name: 'Astou Dieye',    user_id: 'USR-010', driver_id: 'DRV-005', pickup_address: 'Almadies, Ngor Plage',              destination_address: 'Plateau, BRVM',                 category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 2500,  distance_meters: 9100,  payment_status: 'paid',     rating: 5, created_at: hoursAgo(3) },
    { id: 'TX-4422', client_name: 'Cheikh Sarr',    user_id: 'USR-009', driver_id: 'DRV-003', pickup_address: 'Parcelles, Cité Aliou Sow',         destination_address: 'Dakar Centre, Derklé',          category: 'taxi',     type: 'Moto Taxi',     status: 'Terminée',     price: 1300,  distance_meters: 4700,  payment_status: 'paid',     rating: 4, created_at: hoursAgo(2) },
    { id: 'TX-4423', client_name: 'Ndeye Sarr',     user_id: 'USR-006', driver_id: 'DRV-001', pickup_address: 'Dakar Centre, Rue El Hadj M.',      destination_address: 'Grand Yoff, Résidence',         category: 'taxi',     type: 'Moto Taxi',     status: 'En cours',     price: 1700,  distance_meters: 6100,  payment_status: 'pending',  rating: null, created_at: minsAgo(15) },
    { id: 'TX-4424', client_name: 'Mariama Balde',  user_id: 'USR-005', driver_id: 'DRV-007', pickup_address: 'Guédiawaye, SODIDA',                destination_address: 'Plateau, Direction Générale',   category: 'taxi',     type: 'Moto Taxi',     status: 'En cours',     price: 2300,  distance_meters: 8700,  payment_status: 'pending',  rating: null, created_at: minsAgo(5) },
    // Courses Livraison
    { id: 'RD-8820', client_name: 'Fatou Diallo',   user_id: 'USR-001', driver_id: 'DRV-001', pickup_address: 'Plateau, Dakar',                    destination_address: 'Parcelles Assainies',           category: 'delivery', type: 'Livraison Express',    status: 'Terminée',     price: 500,   distance_meters: 5500,  payment_status: 'paid',     product: 'Colis Standard', created_at: daysAgo(5) },
    { id: 'RD-8821', client_name: 'Moussa Ndiaye',  user_id: 'USR-002', driver_id: 'DRV-003', pickup_address: 'Dakar Centre',                      destination_address: 'Guédiawaye',                    category: 'delivery', type: 'Livraison Express',    status: 'En cours',     price: 800,   distance_meters: 8000,  payment_status: 'pending',  product: 'Colis Express', created_at: hoursAgo(2) },
    { id: 'RD-8822', client_name: 'Aminata Koné',   user_id: 'USR-003', driver_id: null,       pickup_address: 'Dakar Sud',                         destination_address: 'Thiès',                         category: 'delivery', type: 'Livraison Express',    status: 'Annulée',      price: 300,   distance_meters: 55000, payment_status: 'refunded', product: 'Courrier', created_at: daysAgo(5) },
    { id: 'RD-8823', client_name: 'Ibrahim Touré',  user_id: 'USR-004', driver_id: 'DRV-005', pickup_address: 'Plateau',                           destination_address: 'Rufisque',                      category: 'delivery', type: 'Livraison Express',    status: 'Terminée',     price: 1500,  distance_meters: 20000, payment_status: 'paid',     product: 'Grand Colis', created_at: daysAgo(4) },
    { id: 'RD-8824', client_name: 'Mariama Balde',  user_id: 'USR-005', driver_id: 'DRV-001', pickup_address: 'Dakar Centre',                      destination_address: 'Dakar Sud',                     category: 'delivery', type: 'Livraison Alimentaire', status: 'Échouée',      price: 600,   distance_meters: 8500,  payment_status: 'failed',   product: 'Alimentaire', created_at: daysAgo(4) },
    { id: 'RD-8825', client_name: 'Ndeye Sarr',     user_id: 'USR-006', driver_id: null,       pickup_address: 'Parcelles',                         destination_address: 'Plateau',                       category: 'delivery', type: 'Livraison Express',    status: 'Auto-annulée', price: 500,   distance_meters: 5000,  payment_status: 'refunded', product: 'Colis Standard', created_at: daysAgo(4) },
    { id: 'RD-8826', client_name: 'Pape Diallo',    user_id: 'USR-007', driver_id: 'DRV-003', pickup_address: 'Almadies',                          destination_address: 'Médina',                        category: 'delivery', type: 'Livraison Express',    status: 'Terminée',     price: 1200,  distance_meters: 12000, payment_status: 'paid',     product: 'Électronique', created_at: daysAgo(3) },
    { id: 'RD-8827', client_name: 'Binta Sylla',    user_id: 'USR-008', driver_id: 'DRV-007', pickup_address: 'Grand Yoff',                        destination_address: 'Ouakam',                        category: 'delivery', type: 'Livraison Express',    status: 'Terminée',     price: 700,   distance_meters: 7500,  payment_status: 'paid',     product: 'Textile', created_at: daysAgo(3) },
    { id: 'RD-8828', client_name: 'Fatou Diallo',   user_id: 'USR-001', driver_id: 'DRV-005', pickup_address: 'Dakar',                             destination_address: 'Thiès',                         category: 'delivery', type: 'Colis Express',        status: 'En cours',     price: 2000,  distance_meters: 65000, payment_status: 'pending',  product: 'Gros colis', created_at: hoursAgo(1) },
    { id: 'RD-8829', client_name: 'Astou Dieye',    user_id: 'USR-010', driver_id: 'DRV-001', pickup_address: 'Plateau',                           destination_address: 'Liberté 6',                     category: 'delivery', type: 'Livraison Express',    status: 'Terminée',     price: 600,   distance_meters: 6000,  payment_status: 'paid',     product: 'Documents', created_at: daysAgo(2) },
    { id: 'RD-8830', client_name: 'Cheikh Sarr',    user_id: 'USR-009', driver_id: 'DRV-003', pickup_address: 'Parcelles',                         destination_address: 'Dakar Centre',                  category: 'delivery', type: 'Livraison Express',    status: 'Terminée',     price: 500,   distance_meters: 5000,  payment_status: 'paid',     product: 'Colis Standard', created_at: daysAgo(1) },
    { id: 'RD-8831', client_name: 'Moussa Ndiaye',  user_id: 'USR-002', driver_id: null,       pickup_address: 'Guédiawaye',                        destination_address: 'Plateau',                       category: 'delivery', type: 'Livraison Express',    status: 'Annulée',      price: 800,   distance_meters: 8000,  payment_status: 'refunded', product: 'Colis Express', created_at: daysAgo(2) },
    { id: 'RD-8832', client_name: 'Ibrahim Touré',  user_id: 'USR-004', driver_id: 'DRV-007', pickup_address: 'Saint-Louis',                       destination_address: 'Dakar Centre',                  category: 'delivery', type: 'Colis Express',        status: 'En cours',     price: 5000,  distance_meters: 95000, payment_status: 'pending',  product: 'Marchandises', created_at: minsAgo(30) },
  ],

  cashout_requests: [
    { id: 'CO-001', driver_id: 'DRV-001', amount: 15000, method: 'Wave',         status: 'En attente', notes: null,                       created_at: hoursAgo(2) },
    { id: 'CO-002', driver_id: 'DRV-003', amount: 20000, method: 'Orange Money', status: 'En attente', notes: null,                       created_at: daysAgo(1) },
    { id: 'CO-003', driver_id: 'DRV-005', amount: 8000,  method: 'Wave',         status: 'Payé',       notes: 'Transféré le 18/03',       created_at: daysAgo(5) },
    { id: 'CO-004', driver_id: 'DRV-006', amount: 12000, method: 'Wave',         status: 'Approuvé',   notes: null,                       created_at: daysAgo(3) },
    { id: 'CO-005', driver_id: 'DRV-007', amount: 5000,  method: 'Orange Money', status: 'Rejeté',     notes: 'Solde insuffisant',        created_at: daysAgo(7) },
    { id: 'CO-006', driver_id: 'DRV-001', amount: 10000, method: 'Wave',         status: 'Payé',       notes: 'Transféré le 10/03',       created_at: daysAgo(10) },
    { id: 'CO-007', driver_id: 'DRV-003', amount: 15000, method: 'Orange Money', status: 'Payé',       notes: 'Transféré le 08/03',       created_at: daysAgo(12) },
  ],

  wallets: [
    { driver_id: 'DRV-001', balance: 24500 },
    { driver_id: 'DRV-003', balance: 30750 },
    { driver_id: 'DRV-005', balance: 13500 },
    { driver_id: 'DRV-006', balance: 19800 },
    { driver_id: 'DRV-007', balance: 17500 },
    { driver_id: 'DRV-009', balance: 11000 },
  ],

  sos_alerts: [
    { id: 'SOS-001', user_id: 'USR-003', driver_id: null,      ride_id: null,       lat: 14.6928, lng: -17.4467, zone: 'Dakar Centre', resolved: true,  created_at: daysAgo(5) },
    { id: 'SOS-002', user_id: 'USR-007', driver_id: 'DRV-001', ride_id: 'TX-4405', lat: 14.7141, lng: -17.2764, zone: 'Rufisque',     resolved: true,  created_at: daysAgo(4) },
    { id: 'SOS-003', user_id: 'USR-005', driver_id: null,      ride_id: null,       lat: 14.6892, lng: -17.4384, zone: 'Plateau',      resolved: false, created_at: daysAgo(1) },
  ],

  ratings: [
    { id: 'RT-001', ride_id: 'TX-4401', driver_id: 'DRV-001', user_id: 'USR-001', score: 5, comment: 'Excellent chauffeur, très ponctuel !', created_at: daysAgo(5) },
    { id: 'RT-002', ride_id: 'TX-4402', driver_id: 'DRV-003', user_id: 'USR-002', score: 4, comment: 'Bien, conduite sûre', created_at: daysAgo(5) },
    { id: 'RT-003', ride_id: 'TX-4404', driver_id: 'DRV-005', user_id: 'USR-004', score: 4, comment: 'Service correct, ponctuel', created_at: daysAgo(4) },
    { id: 'RT-004', ride_id: 'TX-4407', driver_id: 'DRV-003', user_id: 'USR-007', score: 5, comment: 'Très professionnel', created_at: daysAgo(3) },
  ],

  audit_logs: [
    { id: 'AL-001', admin_id: 'admin@livigo.sn', action: 'APPROVE_DRIVER',  entity: 'drivers', entity_id: 'DRV-001', details: 'Approbation conducteur Oumar Sall',         created_at: daysAgo(45) },
    { id: 'AL-002', admin_id: 'admin@livigo.sn', action: 'APPROVE_DRIVER',  entity: 'drivers', entity_id: 'DRV-003', details: 'Approbation conducteur Ibrahima Ba',        created_at: daysAgo(35) },
    { id: 'AL-003', admin_id: 'admin@livigo.sn', action: 'REJECT_DRIVER',   entity: 'drivers', entity_id: 'DRV-004', details: 'Rejet - Documents invalides',               created_at: daysAgo(30) },
    { id: 'AL-004', admin_id: 'admin@livigo.sn', action: 'MANUAL_DISPATCH', entity: 'rides',   entity_id: 'TX-4407', details: 'Dispatch manuel vers DRV-003',              created_at: daysAgo(3) },
    { id: 'AL-005', admin_id: 'admin@livigo.sn', action: 'APPROVE_CASHOUT', entity: 'cashout', entity_id: 'CO-004',  details: 'Validation retrait 12 000 FCFA - DRV-006', created_at: daysAgo(3) },
  ],

  admins: [
    { id: 'ADM-001', email: 'admin@livigo.sn',    password: 'admin123', name: 'Administrateur LiviGo', role: 'superadmin', created_at: daysAgo(180) },
    { id: 'ADM-002', email: 'manager@livigo.sn',  password: 'manager123', name: 'Manager Opérations',  role: 'admin',      created_at: daysAgo(90) },
    { id: 'ADM-003', email: 'support@livigo.sn',  password: 'support123', name: 'Équipe Support',      role: 'support',    created_at: daysAgo(60) },
  ],
}

// Initialise la base une seule fois
let dbInstance = null

export async function getDb() {
  if (dbInstance) return dbInstance

  const adapter = new JSONFile(DATA_FILE)
  const db = new Low(adapter, SEED_DATA)

  await db.read()

  // Si le fichier existe mais est vide, utiliser les données de seed
  if (!db.data || !db.data.drivers) {
    db.data = SEED_DATA
    await db.write()
  }

  dbInstance = db
  return db
}

export { SEED_DATA }
