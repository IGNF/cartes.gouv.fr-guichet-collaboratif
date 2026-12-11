import { env } from "@/env";

export const BASE_URL = import.meta.env.VITE_BASE_URL;
export const FRONT_URL = import.meta.env.VITE_FRONT_URL;
export const ESPACECO_URL = env.APP_ESPACECO_URL;
export const API_URL = ESPACECO_URL + "/gcms/api";

export const HOME_URL = BASE_URL + FRONT_URL;
export const COLLABORATIVE_URL = BASE_URL + "/contribuer-aux-donnees";
export const PROFILE_URL = HOME_URL + "/profile";
export const PAGE_404_URL = HOME_URL + "/page-404";

export const LIST_COMMUNITIES_URL = ESPACECO_URL + "/front-office";
export const DOWNLOAD_DOCUMENT_URL = ESPACECO_URL + "/document/download";

export const USER_PROFILE_API_URL = API_URL + "/users/me";
export const USERS_API_URL = API_URL + "/users";
export const COMMUNITIES_API_URL = API_URL + "/communities";
export const GEOSERVICES_API_URL = API_URL + "/geoservices";
export const DATABASE_API_URL = API_URL + "/databases";
export const GRIDS_API_URL = API_URL + "/grids";

// Geopf links

export const GEOPF_URL = "https://data.geopf.fr";
export const GEOPF_GEOCODING_COMPLETION_URL = GEOPF_URL + "/geocodage/completion";
export const GEOPF_GEOCODING_REVERSE_URL = GEOPF_URL + "/geocodage/reverse";
export const GEOPF_WFS_URL = GEOPF_URL + "/wfs/ows";
export const GEOPF_ALTIMETRY_URL = GEOPF_URL + "/altimetrie/1.0/calcul/alti/rest/elevation.json";

// Header logos
export const CARTESGOUV_LOGO_URL = GEOPF_URL + "/annexes/ressources/header/cartes-gouv-logo.svg";
export const CARTESGOUV_LOGO_DARK_URL = GEOPF_URL + "/annexes/ressources/header/cartes-gouv-logo-dark.svg";

export const REPORTS_API_URL = API_URL + "/reports";
export const REPORTS_WFS_API_URL = API_URL + "/reports/wfs";

export const CARTESGOUV_DISCOVER = BASE_URL + "/decouvrir";

export const DASHBOARD_URL = BASE_URL + "/tableau-de-bord";
export const MY_ACCOUNT_URL = BASE_URL + "/mon-compte";
export const ADMIN_COMMUNITY_URL = BASE_URL + "/espace-collaboratif";

// Header links (all external to community)

export const HELP_URL = BASE_URL + "/aide";
export const HELP_PRODUCER_GUIDE_URL = BASE_URL + "/aide/fr/guides-producteur/";
export const SERVICE_STATUS_URL = BASE_URL + "/aide/fr/niveau-de-service";
export const CONTACT_US_URL = BASE_URL + "/aide/fr/nous-ecrire";

export const EXPLORE_MAPS_URL = BASE_URL + "/explorer-les-cartes";
export const SEARCH_DATA_URL = BASE_URL + "/rechercher-une-donnee";
export const PUBLISH_DATA_URL = BASE_URL + "/publier-une-donnee";
export const CREATE_MAP_URL = BASE_URL + "/creer-une-carte";
export const EXTRACT_DATA_URL = BASE_URL + "/extraire-une-donnee";
export const DISCOVER_URL = BASE_URL + "/decouvrir";

// Footer links
export const SITEMAP_URL = BASE_URL + "/plan-du-site";
export const ACCESSIBILITY_URL = BASE_URL + "/accessibilite";
export const LEGAL_NOTICES_URL = BASE_URL + "/mentions-legales";
export const TERMS_OF_USE_URL = BASE_URL + "/cgu";
export const PERSONAL_DATA_URL = BASE_URL + "/donnees-personnelles";

// Footer logos
const FOOTER_IMG_URL = "https://cartes.gouv.fr/img/footer";
export const NUMERIQUE_GOUV_LOGO_URL = FOOTER_IMG_URL + "/numerique-gouv-logo.png";
export const NUMERIQUE_GOUV_LOGO_DARK_URL = FOOTER_IMG_URL + "/numerique-gouv-logo-dark.png";
export const PARTNER_IGN_LOGO_URL = FOOTER_IMG_URL + "/partenaires/ign.png";
export const PARTNER_MIN_FP_LOGO_URL = FOOTER_IMG_URL + "/partenaires/min_fp.jpg";
export const PARTNER_MIN_ECOLOGIE_LOGO_URL = FOOTER_IMG_URL + "/partenaires/min_ecologie.jpg";
export const PARTNER_CNIG_LOGO_URL = FOOTER_IMG_URL + "/partenaires/logo-rf-cnig.jpg";

// Partners websites
export const PARTNER_IGN_URL = "https://www.ign.fr";
export const PARTNER_MIN_FP_URL = "https://www.transformation.gouv.fr/";
export const PARTNER_MIN_ECOLOGIE_URL = "https://www.ecologie.gouv.fr/";
export const PARTNER_CNIG_URL = "https://cnig.gouv.fr/";

// Analytics
export const MATOMO_URL = "https://matomo.ign.fr/";

// Feedback
export const FEEDBACK_FORM_URL =
    "https://analytics-eu.clickdimensions.com/ignfr-agj1s/pages/p1m65em2efge6nztjxgtq.html?PageId=e53a53a736e3f11184ea7ced8d783e4d";
