import React from 'react'
import { KatAlert } from '@amzn/katal-react'
import { type AcknowledgementModule } from 'src/Model'
import DOMPurify from 'dompurify'
import styles from 'src/components/application/css/AppForm.module.css'
import '../css/Utility.css'

const AcknowledgementComponent = ({
    acknowledgementModule,
}: {
    acknowledgementModule: AcknowledgementModule
}) => {
    const nonEmptyBullets = (bulletList: string[]) =>
        bulletList.filter((b) => b.trim() !== '')

    return (
        // Katal's info alert, the same treatment as the combined-workflow banner, so the
        // colours (light and dark mode) come from Katal rather than custom CSS.
        <KatAlert
            variant="info"
            persistent
            className={styles.ackNote}
            data-cy="acknowledgement_note"
        >
            {acknowledgementModule.ackHeader &&
                acknowledgementModule.ackHeader.trim() !== '' && (
                    <span
                        slot="header"
                        id="acknowledgement_header"
                        data-cy="acknowledgement_header"
                    >
                        {acknowledgementModule.ackHeader}
                    </span>
                )}
            <div
                id="acknowledgement"
                data-cy="acknowledgement"
                className={styles.ackBody}
            >
                {acknowledgementModule.paragraphList
                    ?.filter((p) => p.trim() !== '')
                    .map((paragraph, index) => (
                        <p
                            key={`ack-paragraph-${index}`}
                            data-cy={`ack_paragraph_${index}`}
                            dangerouslySetInnerHTML={{
                                __html: DOMPurify.sanitize(paragraph),
                            }}
                        />
                    ))}

                {acknowledgementModule.bulletBlockList?.map(
                    (block, blockIndex) => {
                        const bullets = nonEmptyBullets(block.bulletList)
                        const hasHeader =
                            block.bulletHeader &&
                            block.bulletHeader.trim() !== ''

                        if (!hasHeader && bullets.length === 0) return null

                        return (
                            <div
                                key={`ack-block-${blockIndex}`}
                                data-cy={`ack_block_${blockIndex}`}
                                className={styles.ackBody}
                            >
                                {hasHeader && (
                                    <p
                                        data-cy={`ack_block_header_${blockIndex}`}
                                        dangerouslySetInnerHTML={{
                                            __html: DOMPurify.sanitize(
                                                block.bulletHeader,
                                            ),
                                        }}
                                    />
                                )}
                                {bullets.length > 0 && (
                                    <ul
                                        data-cy={`ack_bullet_list_${blockIndex}`}
                                    >
                                        {bullets.map((bullet, bulletIndex) => (
                                            <li
                                                key={`ack-bullet-${blockIndex}-${bulletIndex}`}
                                                data-cy={`ack_bullet_${blockIndex}_${bulletIndex}`}
                                                dangerouslySetInnerHTML={{
                                                    __html: DOMPurify.sanitize(
                                                        bullet,
                                                    ),
                                                }}
                                            />
                                        ))}
                                    </ul>
                                )}
                            </div>
                        )
                    },
                )}
            </div>
        </KatAlert>
    )
}

AcknowledgementComponent.displayName = 'Acknowledgement'

export const Acknowledgement = React.memo(AcknowledgementComponent)
