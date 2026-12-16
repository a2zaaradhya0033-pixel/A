import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Questionnaire from 'src/components/questionnaire'
import { DocumentUpload } from 'src/components/documentUploadComponents'
import { ContactInfo } from 'src/components/ContactInfo'
import { type InteractionType } from 'src/metrics/engagementMetrics'
import { Acknowledgement } from 'src/components/Acknowledgement'
import SellerUniversityComponentCollection from 'src/components/sellerUniversity'
import {
    type ApplicationResponse,
    type ContactInfoData,
    type DocUploadModule,
    type FormSubmitResponse,
    type QuestionnaireInfoModule,
    type SellerUniversityModule,
    type AcknowledgementModule,
    type UploadedFile,
} from 'src/Model'
import {
    handleContactInfoChange,
    handleDocumentUploadChangeOld,
    handleDocumentUploadChangeNew,
    handleQuestionnaireChange,
    defaultApplicationData,
    defaultContactInfo,
    defaultDocUploadModule,
    defaultQuestionnaireInfoModule,
    defaultSellerUniversityModule,
    defaultValidationStatus,
    defaultAcknowledgementModule,
    onSubmitFailGetApplicationRequest,
    onSubmitFailPostSubmitRequest,
    onSubmitSuccessGetApplicationRequest,
    onSubmitSuccessPostSubmitRequest,
    handlePostRequest,
    getSanitizedWorkflowMessages,
    getApplicationFormPageStrings,
    useContactInfoRef,
    useDocUploadRef,
    useQuestionnaireRef,
    isMobileApp,
} from '../index'
import { useFetchApprovalEndpoint } from 'src/api/useFetchApprovalEndpoint'
import { usePostApprovalEndpoint } from 'src/api/usePostApprovalEndpoint'
import { type APIResponse } from 'src/api/types'
import { KatAlert, KatButton, KatPopover, KatSpinner } from '@amzn/katal-react'
import { type RestrictionTileContainer } from 'src/components/widget'
import { type Restriction } from 'src/components/widget/models/Model'
import { useFetchFormEndpoint } from 'src/api/useFetchFormEndpoint'
import { useUpstreamTraceId } from 'src/metrics/upstreamTraceId'
import { logEvent } from 'src/logger'
import { LOG_EVENTS } from 'src/logEvents'
import { APPLICATION_DISPLAY_STATUS_CONFIG } from 'src/components/application/constants/applicationDisplayStatusConfig'
import {
    SectionCard,
    SectionHeaderRow,
    type SectionValidation,
} from 'src/components/application/components/SectionCard'
import {
    SubmitChecklist,
    type SubmitChecklistItem,
} from 'src/components/application/components/SubmitChecklist'
import {
    type ValidatedSection,
    useSectionRefs,
    useReportedCreationFailureRef,
} from 'src/components/application/utils/ComponentRefInit'
import {
    reportErrorToHost,
    type WidgetBffFailure,
    type WidgetOnError,
} from 'src/errors/hostErrorReporter'
import styles from '../css/AppForm.module.css'

/** Jumps instead of animating when the seller has asked the OS to reduce motion. */
const prefersReducedMotion = () =>
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** Validated sections in page order, keyed to their card's data-cy prefix. */
const VALIDATED_SECTIONS: Array<[ValidatedSection, string]> = [
    ['Questionnaire', 'questionnaire'],
    ['DocumentUpload', 'document_upload'],
    ['ContactInfo', 'contact_info'],
]

const DOCUMENT_UPLOAD_ELEMENT_ID = 'document_upload_new'

/** Header ids that name each section card. */
const SECTION_HEADER_IDS = {
    Questionnaire: 'questionnaire_header',
    DocumentUpload: `${DOCUMENT_UPLOAD_ELEMENT_ID}_header`,
    ContactInfo: 'contact_info_header',
    SellerUniversity: 'seller_university_header',
}

export const AppForm = ({
    applicationId,
    onFormSubmit,
    includePagePadding,
    restriction,
    callerIdentity,
    onFirstInteraction,
    onApplicationIdResolved,
    encryptedMarketplaceId,
    encryptedMerchantId,
    onError,
}: {
    applicationId: string | undefined | null
    onFormSubmit: (
        postRequestResponse: string[],
        pageHeader: string,
        viewSellingApplicationsTitle: string,
        errorFlag: boolean,
        isSubmitType: boolean,
        restrictionTileMap: Record<string, RestrictionTileContainer | null>,
        applicationSubmissionStatus: string,
        applicationSubmissionStatusString: string,
        failure?: WidgetBffFailure,
    ) => void
    includePagePadding: boolean
    restriction?: Restriction | undefined
    callerIdentity?: string | null | undefined
    onFirstInteraction?: (
        interactionType: InteractionType,
        currentApplicationId?: string | null,
    ) => void
    /** Reports the application this form loaded, which getRestrictionForm creates. */
    onApplicationIdResolved?: (applicationId: string) => void
    encryptedMarketplaceId?: string | undefined
    encryptedMerchantId?: string | null | undefined
    /** Host callback for failures the seller sees that do not reach `onFormSubmit`. */
    onError?: WidgetOnError
}) => {
    const [t] = useTranslation()

    // Upstream trace id (draft_id) from the host page, threaded into the submit
    // funnel metric so it carries draft_id for BIE attribution.
    const traceId = useUpstreamTraceId()

    // State Initialization
    const [applicationData, setApplicationData] = useState<ApplicationResponse>(
        defaultApplicationData,
    )
    const [contactInfo, setContactInfo] =
        useState<ContactInfoData>(defaultContactInfo)
    const [questionnaireInfoModule, setQuestionnaireInfoModule] =
        useState<QuestionnaireInfoModule>(defaultQuestionnaireInfoModule)
    const [docUploadModule, setDocUploadModule] = useState<DocUploadModule>(
        defaultDocUploadModule,
    )
    const [sellerUniversityModule, setSellerUniversityModule] =
        useState<SellerUniversityModule>(defaultSellerUniversityModule)
    const [acknowledgementModule, setAcknowledgementModule] =
        useState<AcknowledgementModule>(defaultAcknowledgementModule)
    const [validationStatus, setValidationStatus] = useState<
        Record<ValidatedSection, SectionValidation>
    >(defaultValidationStatus)
    const [submitLoading, setSubmitLoading] = useState(false)
    const [saveDraftLoading, setSaveDraftLoading] = useState(false)
    const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([])
    const [isDocumentSectionComplete, setIsDocumentSectionComplete] =
        useState<boolean>(false)
    const [formValid, setFormValid] = useState(false)
    const [selectedOptionId, setSelectedOptionId] = useState<string | null>(
        null,
    )
    const [renderingPending, setRenderingPending] = useState<boolean | null>(
        null,
    )
    const [currentApplicationId, setCurrentApplicationId] = useState<
        string | undefined | null
    >(applicationId)
    // Component Ref Initialization
    const contactInfoRef = useContactInfoRef()
    const docUploadRef = useDocUploadRef()
    const questionnaireRef = useQuestionnaireRef()
    const reportedCreationFailureRef = useReportedCreationFailureRef()

    // Callers rebuild `restriction` on every getRestrictions response, so key the
    // load on its value rather than its object identity.
    const formKey = useMemo(
        () =>
            `${applicationId ?? ''}|${
                restriction ? JSON.stringify(restriction) : ''
            }`,
        [applicationId, restriction],
    )

    // Strings Initialization
    let {
        viewSellingApplicationsTitle,
        pageTitle,
        subHeader,
        applicationType,
        toUseUpdatedComponent,
    } = getApplicationFormPageStrings(applicationData)

    const {
        sanitizedCombinedWorkflowHeader,
        sanitizedCombinedWorkflowMessage,
    } = getSanitizedWorkflowMessages(applicationData)
    const mobileApp: boolean = isMobileApp()

    const allowEdits = applicationData.body?.allowEdit ?? false

    const noPermissionMessage =
        applicationData.body?.sellerFacingStringsContainer?.noPermission ?? ''

    const sectionRefs = useSectionRefs()
    /** Returns a handler that scrolls to and focuses the given section. */
    const focusSection = (key: ValidatedSection) => () => {
        const section = sectionRefs[key].current
        section?.scrollIntoView({
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'start',
        })
        section?.focus({ preventScroll: true })
    }

    const isSectionRendered: Record<ValidatedSection, boolean> = {
        Questionnaire: (questionnaireInfoModule.questionList?.length ?? 0) > 0,
        DocumentUpload: true,
        ContactInfo: Boolean(contactInfo.contactHeader),
    }

    const sellerFacingStrings =
        applicationData.body?.sellerFacingStringsContainer

    // Read-only applications show no section status, matching the checklist.
    // A section without its own error string falls back to the generic missing-info strings.
    const sectionValidation = (key: ValidatedSection) =>
        allowEdits
            ? {
                  validationFlag: validationStatus[key].validationFlag,
                  errorString:
                      [
                          validationStatus[key].errorString,
                          sellerFacingStrings?.missingInfo,
                          sellerFacingStrings?.applicationProvideValidAnswer,
                      ].find(Boolean) ?? '',
              }
            : undefined

    const checklistItems: SubmitChecklistItem[] = VALIDATED_SECTIONS.flatMap(
        ([key, sectionKey]) => {
            const validation = sectionValidation(key)
            return isSectionRendered[key] &&
                validation &&
                !validation.validationFlag &&
                validation.errorString
                ? [
                      {
                          sectionKey,
                          errorString: validation.errorString,
                          onSelect: focusSection(key),
                      },
                  ]
                : []
        },
    )

    // The BFF answers a failed creation with 200 and only the status, so the
    // requested application is the identity. Report it once per request.
    const reportCreationFailure = (
        response: APIResponse<ApplicationResponse>,
    ) => {
        if (response.result?.applicationDisplayStatus !== 'CREATION_FAILED') {
            reportedCreationFailureRef.current = undefined
            return
        }
        if (reportedCreationFailureRef.current === formKey) {
            return
        }
        reportedCreationFailureRef.current = formKey
        reportErrorToHost(onError, {
            errorType: 'APPLICATION_CREATION_FAILED',
            error: new Error('Application creation failed'),
            applicationId: applicationId ?? undefined,
            callerIdentity: callerIdentity ?? undefined,
        })
    }

    // Get request call to fetch application data
    const [applicationLoading, fetchApproval] = useFetchApprovalEndpoint(
        (response) => {
            onSubmitSuccessGetApplicationRequest(
                response,
                setApplicationData,
                setContactInfo,
                setDocUploadModule,
                setQuestionnaireInfoModule,
                setSellerUniversityModule,
                setValidationStatus,
                (type) => (applicationType = type),
                (component) => (toUseUpdatedComponent = component),
                setAcknowledgementModule,
            )
            setCurrentApplicationId(response.result?.body?.applicationId)
            reportCreationFailure(response)
            logEvent(LOG_EVENTS.APPLICATION_FETCH_SUCCEEDED, {
                applicationId: response.result?.body?.applicationId,
            })
        },
        (response) => {
            onSubmitFailGetApplicationRequest(
                response,
                onFormSubmit,
                pageTitle,
                viewSellingApplicationsTitle,
            )
        },
    )
    const [formLoading, fetchForm] = useFetchFormEndpoint(
        (response) => {
            onSubmitSuccessGetApplicationRequest(
                response,
                setApplicationData,
                setContactInfo,
                setDocUploadModule,
                setQuestionnaireInfoModule,
                setSellerUniversityModule,
                setValidationStatus,
                (type) => (applicationType = type),
                (component) => (toUseUpdatedComponent = component),
                setAcknowledgementModule,
            )
            setCurrentApplicationId(response.result?.body?.applicationId)
            reportCreationFailure(response)
        },
        (response) => {
            onSubmitFailGetApplicationRequest(
                response,
                onFormSubmit,
                pageTitle,
                viewSellingApplicationsTitle,
            )
        },
    )

    // Post request call to save/submit application form data
    const postApproval = usePostApprovalEndpoint(
        (postSubmitResponse: APIResponse<FormSubmitResponse>) => {
            logEvent(LOG_EVENTS.APPLICATION_POST_RESPONSE_RECEIVED, {
                isSubmit: applicationData.isSubmit,
            })
            onSubmitSuccessPostSubmitRequest(
                postSubmitResponse,
                applicationData,
                onFormSubmit,
                pageTitle,
                viewSellingApplicationsTitle,
            )
        },
        (postSubmitResponse: APIResponse<FormSubmitResponse>) => {
            onSubmitFailPostSubmitRequest(
                postSubmitResponse,
                onFormSubmit,
                pageTitle,
                viewSellingApplicationsTitle,
            )
        },
    )

    // function to handle submit/save call of application form
    const handleSubmit = handlePostRequest(
        currentApplicationId ?? applicationId,
        applicationData,
        setApplicationData,
        setSubmitLoading,
        setSaveDraftLoading,
        uploadedFiles,
        docUploadModule,
        setDocUploadModule,
        setUploadedFiles,
        questionnaireInfoModule,
        setQuestionnaireInfoModule,
        contactInfo,
        postApproval,
        encryptedMarketplaceId,
        encryptedMerchantId,
        callerIdentity,
        traceId,
        (failure) => {
            reportErrorToHost(onError, {
                ...failure,
                applicationId:
                    currentApplicationId ?? applicationId ?? undefined,
                callerIdentity: callerIdentity ?? undefined,
            })
        },
    )

    // Callback function to handle input changes in components
    const handleContactInfoChangeHandler = handleContactInfoChange(
        contactInfoRef,
        setValidationStatus,
        setContactInfo,
    )
    const handleDocumentUploadChangeOldHandler = handleDocumentUploadChangeOld(
        docUploadRef,
        setValidationStatus,
        setDocUploadModule,
        setUploadedFiles,
    )
    const handleDocumentUploadChangeNewHandler = handleDocumentUploadChangeNew(
        setDocUploadModule,
        setUploadedFiles,
    )
    const handleQuestionnaireChangeHandler = handleQuestionnaireChange(
        questionnaireRef,
        setValidationStatus,
        setQuestionnaireInfoModule,
        setSelectedOptionId,
    )

    useEffect(() => {
        if (currentApplicationId) {
            onApplicationIdResolved?.(currentApplicationId)
        }
    }, [currentApplicationId, onApplicationIdResolved])

    // set application id based on get application data call
    useEffect(() => {
        if (restriction) {
            void fetchForm(
                restriction,
                callerIdentity,
                encryptedMarketplaceId,
                encryptedMerchantId,
            )
        } else if (applicationId) {
            void fetchApproval(undefined, {
                applicationId,
                callerIdentity: callerIdentity ?? undefined,
                encryptedMarketplaceId,
                encryptedMerchantId: encryptedMerchantId ?? undefined,
            })
            logEvent(LOG_EVENTS.APPLICATION_FETCH_REQUESTED, { applicationId })
        }
    }, [formKey])

    // util function to use updated docUpload component
    useEffect(() => {
        setValidationStatus((prevFormValid) => ({
            ...prevFormValid,
            DocumentUpload: {
                validationFlag: isDocumentSectionComplete,
                errorString: prevFormValid.DocumentUpload.errorString,
            },
        }))
    }, [isDocumentSectionComplete])

    // Update form validity based on validationStatus
    useEffect(() => {
        const { DocumentUpload, ContactInfo, Questionnaire } = validationStatus
        const allComponentsValid =
            DocumentUpload.validationFlag &&
            ContactInfo.validationFlag &&
            Questionnaire.validationFlag
        setFormValid(allComponentsValid && allowEdits)
    }, [validationStatus])

    // check if application has rendered
    useEffect(() => {
        if (applicationLoading || formLoading) {
            setRenderingPending(true)
        } else if (
            !applicationLoading &&
            !formLoading &&
            renderingPending === true
        ) {
            setRenderingPending(false)
        }
    }, [applicationLoading, formLoading])

    const applicationDisplayStatus = applicationData.applicationDisplayStatus
    const alertConfig = applicationDisplayStatus
        ? APPLICATION_DISPLAY_STATUS_CONFIG[applicationDisplayStatus]
        : null
    const alertDescription = alertConfig?.useServerMessage
        ? applicationData.applicationDisplayMessage?.trim()
        : alertConfig?.description
        ? t(alertConfig.description)
        : undefined

    return (
        <>
            {applicationLoading || formLoading ? (
                <KatSpinner />
            ) : alertConfig ? (
                <div
                    className={includePagePadding ? 'page-padding' : ''}
                    role={alertConfig.useServerMessage ? 'alert' : undefined}
                >
                    <KatAlert
                        variant={alertConfig.variant}
                        persistent
                        header={
                            alertConfig.header
                                ? t(alertConfig.header)
                                : undefined
                        }
                        description={alertDescription ?? ''}
                        data-cy="application_display_status_alert"
                        data-application-display-status={
                            applicationDisplayStatus
                        }
                    />
                </div>
            ) : (
                <div
                    className={`${styles.appForm} ${
                        includePagePadding ? 'page-padding' : ''
                    }`}
                    data-cy="app_form"
                >
                    {sanitizedCombinedWorkflowHeader !== '' &&
                        sanitizedCombinedWorkflowMessage !== '' && (
                            <>
                                <KatAlert
                                    id="information_banner"
                                    variant="info"
                                    header={sanitizedCombinedWorkflowHeader}
                                    description={
                                        sanitizedCombinedWorkflowMessage
                                    }
                                    className={`information-banner ${styles.infoBanner}`}
                                    data-cy="information-banner"
                                    persistent
                                />
                                <br />
                            </>
                        )}

                    <h3 data-cy="page_title">{pageTitle}</h3>

                    {subHeader && (
                        <p data-cy="sub_header" className="subHeader">
                            {subHeader}
                        </p>
                    )}

                    {/* Render the SU widgets from the moduleIds we get from the SAW BFF */}
                    {!mobileApp &&
                        sellerUniversityModule.moduleIds.length > 0 && (
                            <SectionCard
                                sectionKey="seller_university"
                                labelledBy={SECTION_HEADER_IDS.SellerUniversity}
                            >
                                <SellerUniversityComponentCollection
                                    elementIds={sellerUniversityModule.moduleIds.map(
                                        (moduleId, index) =>
                                            `seller_university_component_${index}`,
                                    )}
                                    header={
                                        <SectionHeaderRow>
                                            <h4
                                                id={
                                                    SECTION_HEADER_IDS.SellerUniversity
                                                }
                                                className="header"
                                            >
                                                {
                                                    sellerUniversityModule.sellerUniversityHeaderString
                                                }
                                            </h4>
                                        </SectionHeaderRow>
                                    }
                                    moduleIds={sellerUniversityModule.moduleIds}
                                    isRequiredToWatch={
                                        sellerUniversityModule.isRequiredToWatch
                                    }
                                />
                            </SectionCard>
                        )}

                    {questionnaireInfoModule.questionList &&
                        questionnaireInfoModule.questionList.length > 0 && (
                            <SectionCard
                                sectionKey="questionnaire"
                                validation={sectionValidation('Questionnaire')}
                                labelledBy={SECTION_HEADER_IDS.Questionnaire}
                                onSelect={focusSection('Questionnaire')}
                                ref={sectionRefs.Questionnaire}
                            >
                                <Questionnaire
                                    applicationId={
                                        currentApplicationId ??
                                        applicationId ??
                                        ''
                                    }
                                    questionnaireInfoModule={
                                        questionnaireInfoModule
                                    }
                                    onChange={handleQuestionnaireChangeHandler}
                                    onFirstInteraction={(interactionType) =>
                                        onFirstInteraction?.(
                                            interactionType,
                                            currentApplicationId ??
                                                applicationId,
                                        )
                                    }
                                    svcStringsContainer={
                                        applicationData.body
                                            ?.sellerFacingStringsContainer
                                            ?.serialCodeValidationStringsContainer
                                    }
                                    encryptedMarketplaceId={
                                        encryptedMarketplaceId
                                    }
                                    encryptedMerchantId={encryptedMerchantId}
                                    ref={questionnaireRef}
                                />
                            </SectionCard>
                        )}

                    <SectionCard
                        sectionKey="document_upload"
                        validation={sectionValidation('DocumentUpload')}
                        labelledBy={SECTION_HEADER_IDS.DocumentUpload}
                        onSelect={focusSection('DocumentUpload')}
                        ref={sectionRefs.DocumentUpload}
                    >
                        <DocumentUpload
                            elementId={DOCUMENT_UPLOAD_ELEMENT_ID}
                            documentUploadModule={docUploadModule}
                            onChange={handleDocumentUploadChangeNewHandler}
                            onFirstInteraction={(interactionType) =>
                                onFirstInteraction?.(
                                    interactionType,
                                    currentApplicationId ?? applicationId,
                                )
                            }
                            selectedOptionId={selectedOptionId}
                            renderingPending={renderingPending}
                            setIsDocumentSectionComplete={
                                setIsDocumentSectionComplete
                            }
                            errorCode={applicationData.body?.errorCode}
                        />
                    </SectionCard>

                    {contactInfo.contactHeader && (
                        <SectionCard
                            sectionKey="contact_info"
                            validation={sectionValidation('ContactInfo')}
                            labelledBy={SECTION_HEADER_IDS.ContactInfo}
                            onSelect={focusSection('ContactInfo')}
                            ref={sectionRefs.ContactInfo}
                        >
                            <ContactInfo
                                contactInfo={contactInfo}
                                onChange={handleContactInfoChangeHandler}
                                onFirstInteraction={() =>
                                    onFirstInteraction?.(
                                        'contact_info',
                                        currentApplicationId ?? applicationId,
                                    )
                                }
                                ref={contactInfoRef}
                            />
                        </SectionCard>
                    )}

                    {acknowledgementModule.ackModuleExists === 'true' && (
                        <Acknowledgement
                            acknowledgementModule={acknowledgementModule}
                        />
                    )}

                    <SubmitChecklist items={checklistItems} />
                    <div className={styles.footerActions}>
                        <KatPopover
                            kat-aria-behavior="tooltip"
                            position="top"
                            trigger-type="hover"
                            disabled={allowEdits}
                        >
                            <KatButton
                                id="submit_button"
                                data-cy="submit_button"
                                slot="trigger"
                                variant="primary"
                                className={styles.actionButton}
                                onClick={async () => {
                                    await handleSubmit(true)
                                }}
                                disabled={
                                    !allowEdits ||
                                    !formValid ||
                                    saveDraftLoading
                                }
                                loading={submitLoading ? true : undefined}
                            >
                                {
                                    applicationData.body
                                        ?.translatedSubmitButtonString
                                }
                            </KatButton>
                            {noPermissionMessage}
                        </KatPopover>
                        <KatPopover
                            kat-aria-behavior="tooltip"
                            position="top"
                            trigger-type="hover"
                            disabled={allowEdits}
                        >
                            <KatButton
                                id="save_draft_button"
                                variant="tertiary"
                                className={`${styles.actionButton} ${styles.saveDraftButton}`}
                                loading={saveDraftLoading ? true : undefined}
                                onClick={async () => {
                                    await handleSubmit(false)
                                }}
                                slot="trigger"
                                disabled={!allowEdits ? true : submitLoading}
                                data-cy="save_draft_button"
                            >
                                {
                                    applicationData.body
                                        ?.translatedSaveButtonString
                                }
                            </KatButton>
                            {noPermissionMessage}
                        </KatPopover>
                    </div>
                </div>
            )}
        </>
    )
}
