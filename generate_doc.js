import fs from 'fs';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';

const doc = new Document({
    sections: [
        {
            properties: {},
            children: [
                new Paragraph({
                    text: "Liste des URLs et Accès de l'Application LiviGo",
                    heading: HeadingLevel.HEADING_1,
                }),
                new Paragraph({ text: "" }),
                new Paragraph({
                    text: "1. Accès Public (Aucune authentification requise)",
                    heading: HeadingLevel.HEADING_2,
                }),
                new Paragraph({ text: "Ces pages sont accessibles librement sur le web." }),
                new Paragraph({ bullet: { level: 0 }, text: "/ : Page de lancement (App Launcher) ou redirection initiale." }),
                new Paragraph({ bullet: { level: 0 }, text: "/login : Page de connexion à l'administration." }),
                
                new Paragraph({ text: "" }),
                new Paragraph({
                    text: "2. Accès Mobile (Via WebView)",
                    heading: HeadingLevel.HEADING_2,
                }),
                new Paragraph({ text: "Routes spécifiques chargées dans les applications mobiles natives (via Capacitor/Expo)." }),
                new Paragraph({ bullet: { level: 0 }, text: "/mobile/user : Interface complète de l'application Client." }),
                new Paragraph({ bullet: { level: 0 }, text: "/mobile/driver : Interface complète de l'application Chauffeur/Livreur." }),

                new Paragraph({ text: "" }),
                new Paragraph({
                    text: "3. Accès Administrateur (Routes Protégées)",
                    heading: HeadingLevel.HEADING_2,
                }),
                new Paragraph({ text: "Toutes les routes suivantes sont protégées par un composant RequireAuth. Accès réservé aux administrateurs connectés." }),
                
                new Paragraph({ text: "" }),
                new Paragraph({ text: "Tableau de Bord & Utilisateurs", heading: HeadingLevel.HEADING_3 }),
                new Paragraph({ bullet: { level: 0 }, text: "/dashboard : Tableau de bord principal." }),
                new Paragraph({ bullet: { level: 0 }, text: "/users : Gestion des clients/utilisateurs." }),

                new Paragraph({ text: "Gestion des Chauffeurs", heading: HeadingLevel.HEADING_3 }),
                new Paragraph({ bullet: { level: 0 }, text: "/drivers/all : Tous les chauffeurs." }),
                new Paragraph({ bullet: { level: 0 }, text: "/drivers/status : Statut des chauffeurs." }),
                new Paragraph({ bullet: { level: 0 }, text: "/drivers/map : Carte (Suivi GPS)." }),
                new Paragraph({ bullet: { level: 0 }, text: "/drivers/heatmap : Carte de chaleur (Demandes vs. Chauffeurs)." }),
                new Paragraph({ bullet: { level: 0 }, text: "/drivers/pending : Inscriptions en attente." }),
                new Paragraph({ bullet: { level: 0 }, text: "/drivers/rejected : Inscriptions rejetées." }),
                new Paragraph({ bullet: { level: 0 }, text: "/drivers/vehicles : Gestion des véhicules." }),
                new Paragraph({ bullet: { level: 0 }, text: "/drivers/bonuses : Bonus des chauffeurs." }),
                new Paragraph({ bullet: { level: 0 }, text: "/drivers/expiring-docs | /drivers/expired-docs : Documents expirés ou sur le point de l'être." }),

                new Paragraph({ text: "Gestion des Courses et Livraisons", heading: HeadingLevel.HEADING_3 }),
                new Paragraph({ bullet: { level: 0 }, text: "/delivery/products : Gestion des produits à livrer." }),
                new Paragraph({ bullet: { level: 0 }, text: "/delivery/rides/active : Livraisons actives." }),
                new Paragraph({ bullet: { level: 0 }, text: "/delivery/rides/completed : Livraisons terminées." }),
                new Paragraph({ bullet: { level: 0 }, text: "/delivery/rides/cancelled : Livraisons annulées." }),
                new Paragraph({ bullet: { level: 0 }, text: "/taxi/rides/active : Courses de taxi actives." }),
                new Paragraph({ bullet: { level: 0 }, text: "/taxi/rides/completed : Courses de taxi terminées." }),

                new Paragraph({ text: "Dispatch et Support", heading: HeadingLevel.HEADING_3 }),
                new Paragraph({ bullet: { level: 0 }, text: "/dispatch/manual : Dispatching manuel des courses." }),
                new Paragraph({ bullet: { level: 0 }, text: "/dispatch/ai-v2 : Dispatching assisté par l'IA." }),
                new Paragraph({ bullet: { level: 0 }, text: "/support/sos : Alertes SOS." }),
                new Paragraph({ bullet: { level: 0 }, text: "/support/customer-service : Service client." }),

                new Paragraph({ text: "Rapports et Analytique", heading: HeadingLevel.HEADING_3 }),
                new Paragraph({ bullet: { level: 0 }, text: "/reports/financial : Rapports financiers." }),
                new Paragraph({ bullet: { level: 0 }, text: "/reports/operations : Rapports opérationnels." }),
                new Paragraph({ bullet: { level: 0 }, text: "/reports/drivers : Rapports sur les chauffeurs." }),
                new Paragraph({ bullet: { level: 0 }, text: "/reports/analytics | /analytics/advanced : Analytique détaillée et avancée." }),

                new Paragraph({ text: "Paramètres et Configuration Système (Setup)", heading: HeadingLevel.HEADING_3 }),
                new Paragraph({ bullet: { level: 0 }, text: "/setup/zones : Paramétrage des zones de livraison." }),
                new Paragraph({ bullet: { level: 0 }, text: "/setup/services : Types de services proposés." }),
                new Paragraph({ bullet: { level: 0 }, text: "/setup/pricing-params | /setup/pricecards : Tarification et prix." }),
                new Paragraph({ bullet: { level: 0 }, text: "/setup/promo-codes : Codes promotionnels." }),
                new Paragraph({ bullet: { level: 0 }, text: "/settings/admins : Gestion des comptes administrateurs." }),
                new Paragraph({ bullet: { level: 0 }, text: "/settings/roles : Gestion des permissions." }),
                new Paragraph({ bullet: { level: 0 }, text: "/settings/general : Paramètres globaux de l'app." }),
                new Paragraph({ bullet: { level: 0 }, text: "/settings/payment-method : Moyens de paiement." }),

                new Paragraph({ text: "Contenu et Transactions", heading: HeadingLevel.HEADING_3 }),
                new Paragraph({ bullet: { level: 0 }, text: "/content/cms : Gestion du contenu." }),
                new Paragraph({ bullet: { level: 0 }, text: "/content/promotions : Offres promotionnelles." }),
                new Paragraph({ bullet: { level: 0 }, text: "/transactions/cashout : Demandes de retrait des chauffeurs." }),
                new Paragraph({ bullet: { level: 0 }, text: "/transactions/mobile-money-test : Tests d'intégration Mobile Money." }),

                new Paragraph({ text: "Fonctionnalités Premium et Avancées", heading: HeadingLevel.HEADING_3 }),
                new Paragraph({ bullet: { level: 0 }, text: "/tracking/realtime : Suivi en temps réel complet." }),
                new Paragraph({ bullet: { level: 0 }, text: "/chat/inbox : Messagerie interne." }),
                new Paragraph({ bullet: { level: 0 }, text: "/corporate : Comptes d'entreprises (B2B)." }),
                new Paragraph({ bullet: { level: 0 }, text: "/delivery/proof : Preuves de livraisons (Photos LiviPro)." }),
            ],
        },
    ],
});

Packer.toBuffer(doc).then((buffer) => {
    fs.writeFileSync("URLs_Acces_LiviGo.docx", buffer);
    console.log("Document généré avec succès sous URLs_Acces_LiviGo.docx");
}).catch((err) => {
    console.error("Erreur lors de la génération du document:", err);
});
