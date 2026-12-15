import Tag from "@codegouvfr/react-dsfr/Tag";
import { cx } from "@codegouvfr/react-dsfr/tools/cx";

import { useTranslation } from "@/i18n";

interface LinkedObjectTagsProps {
    ids: string[];
    layerTitle?: string;
    hintId?: string;
    invalidIds?: string[];
    onRemove?: (id: string) => void;
}

export default function LinkedObjectTags(props: LinkedObjectTagsProps) {
    const { ids, layerTitle, hintId, invalidIds, onRemove } = props;
    const { t } = useTranslation({ LinkedObjectTags });

    return (
        <div className="linked-object-tags">
            {layerTitle && (
                <p id={hintId} className={cx("fr-hint-text", "linked-object-tags__hint")}>
                    {t("layer_hint", { layer: layerTitle })}
                </p>
            )}
            {ids.length > 0 && (
                <ul className="fr-tags-group" aria-label={t("linked_objects")}>
                    {ids.map((id) => {
                        const isInvalid = !!invalidIds?.includes(id);
                        const className = cx("linked-object-tag", isInvalid && "linked-object-tag--error");
                        const title = isInvalid ? t("not_found", { id }) : undefined;

                        return (
                            <li key={id}>
                                {onRemove ? (
                                    <Tag
                                        small
                                        dismissible
                                        className={className}
                                        title={title}
                                        nativeButtonProps={{ "aria-label": t("remove", { id }), onClick: () => onRemove(id) }}
                                    >
                                        {id}
                                    </Tag>
                                ) : (
                                    <Tag small className={className} title={title}>
                                        {id}
                                    </Tag>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
