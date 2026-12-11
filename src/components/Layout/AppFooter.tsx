import { headerFooterDisplayItem } from "@codegouvfr/react-dsfr/Display";
import Footer from "@codegouvfr/react-dsfr/Footer";
import { useCommunityStore, useUserStore } from "@/store";
import { useTranslation } from "@/i18n";
import Button from "@codegouvfr/react-dsfr/Button";
import { useIsDark } from "@codegouvfr/react-dsfr/useIsDark";
import { useState, useEffect } from "react";
import {
    ACCESSIBILITY_URL,
    BASE_URL,
    LEGAL_NOTICES_URL,
    NUMERIQUE_GOUV_LOGO_DARK_URL,
    NUMERIQUE_GOUV_LOGO_URL,
    PARTNER_CNIG_LOGO_URL,
    PARTNER_CNIG_URL,
    PARTNER_IGN_LOGO_URL,
    PARTNER_IGN_URL,
    PARTNER_MIN_ECOLOGIE_LOGO_URL,
    PARTNER_MIN_ECOLOGIE_URL,
    PARTNER_MIN_FP_LOGO_URL,
    PARTNER_MIN_FP_URL,
    PERSONAL_DATA_URL,
    SITEMAP_URL,
    TERMS_OF_USE_URL,
} from "@/constants/urls";
import Display from "@codegouvfr/react-dsfr/Display/Display";

const AppFooter: React.FC = () => {
    const { user } = useUserStore();
    const { community } = useCommunityStore();
    const { isDark } = useIsDark();

    const [isExtended, setIsExtended] = useState(false);

    useEffect(() => {
        if (isExtended) {
            setTimeout(() => window.scrollTo({ left: 0, top: document.body.scrollHeight, behavior: "smooth" }), 1);
        }
    }, [isExtended]);

    const { t } = useTranslation({ AppFooter });

    const showFullFooter = !community || !user || isExtended;
    return (
        <div className={`${community && user ? "app-footer-main" : ""} ${isExtended ? "app-footer-extended" : ""}`}>
            {isExtended && (
                <Button
                    iconId="fr-icon-close-line"
                    iconPosition="right"
                    onClick={() => setIsExtended(!isExtended)}
                    priority="tertiary no outline"
                    title={t("close")}
                    className="app-footer-close"
                >
                    Fermer
                </Button>
            )}
            <Footer
                websiteMapLinkProps={{
                    href: SITEMAP_URL,
                }}
                accessibility="partially compliant"
                accessibilityLinkProps={{
                    href: ACCESSIBILITY_URL,
                }}
                termsLinkProps={{ href: LEGAL_NOTICES_URL }}
                brandTop={
                    showFullFooter ? (
                        <>
                            République
                            <br />
                            Française
                        </>
                    ) : (
                        <></>
                    )
                }
                operatorLogo={
                    showFullFooter
                        ? {
                              orientation: "horizontal",
                              imgUrl: isDark ? NUMERIQUE_GOUV_LOGO_DARK_URL : NUMERIQUE_GOUV_LOGO_URL,
                              alt: "numerique.gouv.fr",
                          }
                        : undefined
                }
                contentDescription={showFullFooter ? t("content_description") : undefined}
                bottomItems={[
                    {
                        linkProps: {
                            href: TERMS_OF_USE_URL,
                        },
                        text: t("conditions_generales"),
                    },
                    {
                        linkProps: {
                            href: PERSONAL_DATA_URL,
                        },
                        text: t("donnees_personnelles"),
                    },
                    headerFooterDisplayItem,
                ]}
                homeLinkProps={{
                    href: BASE_URL,
                    title: t("home_link"),
                }}
                partnersLogos={
                    showFullFooter
                        ? {
                              main: {
                                  alt: t("partner_1"),
                                  href: PARTNER_IGN_URL,
                                  imgUrl: PARTNER_IGN_LOGO_URL,
                              },
                              sub: [
                                  {
                                      alt: t("partner_2"),
                                      href: PARTNER_MIN_FP_URL,
                                      imgUrl: PARTNER_MIN_FP_LOGO_URL,
                                  },
                                  {
                                      alt: t("partner_3"),
                                      href: PARTNER_MIN_ECOLOGIE_URL,
                                      imgUrl: PARTNER_MIN_ECOLOGIE_LOGO_URL,
                                  },
                                  {
                                      alt: t("partner_4"),
                                      href: PARTNER_CNIG_URL,
                                      imgUrl: PARTNER_CNIG_LOGO_URL,
                                  },
                              ],
                          }
                        : undefined
                }
                license={
                    showFullFooter ? (
                        t("licence")
                    ) : (
                        <Button
                            iconId={"fr-icon-arrow-up-s-line"}
                            onClick={() => setIsExtended(!isExtended)}
                            priority="tertiary no outline"
                            title={t("close")}
                            className="app-footer-arrow"
                        />
                    )
                }
                domains={showFullFooter ? undefined : []}
                classes={showFullFooter ? { operatorLogo: "app-footer-operator-logo" } : { body: "app-footer-body", root: "app-footer-root" }}
            />
            <Display />
        </div>
    );
};

export default AppFooter;
