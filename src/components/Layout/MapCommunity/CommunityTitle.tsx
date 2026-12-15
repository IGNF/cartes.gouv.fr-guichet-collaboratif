import Button from "@codegouvfr/react-dsfr/Button";
import DOMPurify from "dompurify";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { useTranslation } from "@/i18n";
import { useCommunityStore } from "@/store/useCommunityStore";
import { BASE_URL, ESPACECO_URL } from "@/constants/urls";
import useKeyEvent from "@/hooks/useKeyEvent";

const BLOCK_TAGS = ["p", "div", "li", "tr", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6"];

// Turn the HTML written by community managers in the espace collaboratif into plain text with links and images.
//Display only images and links

const sanitizeCommunityHtml = (html?: string | null): string => {
    if (!html) return "";
    const body = DOMPurify.sanitize(html, {
        RETURN_DOM: true,
        ALLOWED_TAGS: ["a", "img", "br", ...BLOCK_TAGS],
        ALLOWED_ATTR: ["href", "title", "src", "alt"],
    });
    if (!body || (!body.textContent?.trim() && !body.querySelector("img[src]"))) return "";

    // Line breaks of the HTML source are not meaningful, only <br> and blocks are
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        walker.currentNode.textContent = (walker.currentNode.textContent ?? "").replace(/\s+/g, " ");
    }
    body.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
    body.querySelectorAll(BLOCK_TAGS.join(",")).forEach((block) => block.replaceWith(...Array.from(block.childNodes), "\n"));

    const openInNewTab = (link: HTMLAnchorElement) => {
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener noreferrer");
    };
    body.querySelectorAll("img").forEach((image) => {
        const src = image.getAttribute("src");
        try {
            if (!src) throw new Error("no src");
            image.setAttribute("src", new URL(src, ESPACECO_URL + "/").href);
            image.setAttribute("alt", image.getAttribute("alt") ?? "");
            image.setAttribute("loading", "lazy");
            if (!image.closest("a")) {
                // Image preview wrapped in a link to the full-size image
                const link = document.createElement("a");
                link.setAttribute("href", image.src);
                image.replaceWith(link);
                link.append(image);
            }
        } catch {
            image.remove();
        }
    });
    body.querySelectorAll("a").forEach((link) => {
        const href = link.getAttribute("href");
        try {
            if (!href) throw new Error("no href");
            link.setAttribute("href", new URL(href, ESPACECO_URL + "/").href);
            openInNewTab(link);
        } catch {
            link.replaceWith(...Array.from(link.childNodes));
        }
    });

    return body.innerHTML.replace(/ *\n[ \n]*/g, "\n").trim();
};

export default function CommunityTitle() {
    const { t } = useTranslation({ CommunityTitle });
    const community = useCommunityStore((state) => state.community);

    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const infoId = useId();

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false);
        };
        if (isOpen) {
            document.addEventListener("mousedown", handleClickOutside);
        }
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [isOpen]);

    useKeyEvent(
        "keydown",
        useCallback((event: KeyboardEvent) => {
            if (event.key === "Escape") setIsOpen(false);
        }, []),
        isOpen
    );

    const description = community?.description;
    const editorial = community?.editorial;
    const about = community?.about;
    const info = useMemo(() => {
        const sections = [description, editorial].map(sanitizeCommunityHtml).filter(Boolean);
        return sections.length > 0 ? sections.join("\n\n") : sanitizeCommunityHtml(about);
    }, [description, editorial, about]);
    const hasInfo = info.length > 0;

    if (!community) return null;

    return (
        <div className="community-title-wrapper" ref={containerRef}>
            <div className="community-title-card">
                <img className="community-title-logo" src={community.logoUrl || `${BASE_URL}/img/placeholder.1x1.png`} alt={t("logo_alt")} />
                <p className="community-title-name" title={community.name}>
                    {community.name}
                </p>
                <Button
                    iconId="fr-icon-information-line"
                    priority="tertiary no outline"
                    title={t("info_button_title")}
                    onClick={() => setIsOpen((prev) => !prev)}
                    nativeButtonProps={{
                        "aria-label": t("info_button_title"),
                        "aria-expanded": isOpen,
                        "aria-controls": isOpen ? infoId : undefined,
                    }}
                    disabled={!hasInfo}
                />
            </div>

            {isOpen && hasInfo && <div className="community-title-info" id={infoId} dangerouslySetInnerHTML={{ __html: info }} />}
        </div>
    );
}
