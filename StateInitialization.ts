// src/constants/defaultStates.ts

import {
    ApplicationResponse,
    ContactInfoData,
    DocUploadModule,
    QuestionnaireInfoModule,
    SellerUniversityModule,
    AcknowledgementModule,
} from 'src/Model'

export const defaultApplicationData: ApplicationResponse = {}

export const defaultContactInfo: ContactInfoData = {
    contactHeader: '',
    contactOptionalLabel: '',
    emailLabel1: '',
    emailLabel2: '',
    emailPlaceholder: '',
    merchantEmail: '',
    merchantPhone: '',
    phoneLabel1: '',
    phoneLabel2: '',
    contactEmailError: '',
}

export const defaultDocUploadModule: DocUploadModule = {
    docUploads: [],
    classIdToDraftDocsMap: {},
    fileDeleteModalContent: '',
    alexandriaHiddenFields: {},
    alexandriaSignatureInputParams: '',
    requiredDocTypeList: '',
    buttonCancel: '',
    buttonDelete: '',
    deleteFileQuestion: '',
    fileDeleted: '',
    filesSelectString: '',
    filesDropString: '',
    fileSizeErrorString: '',
    unsupportedFileTypeErrorString: '',
    sellerUniversityHeader: '',
}

export const defaultQuestionnaireInfoModule: QuestionnaireInfoModule = {
    questMiniHeader: '',
    questHeader: '',
    questionList: [],
    stringIdToLocalizedMap: {},
}

export const defaultSellerUniversityModule: SellerUniversityModule = {
    moduleIds: [],
    isRequiredToWatch: false,
    sellerUniversityHeaderString: '',
}

export const defaultAcknowledgementModule: AcknowledgementModule = {
    ackHeader: '',
    paragraphList: [],
    bulletBlockList: [],
    ackModuleExists: 'false',
}

export const defaultValidationStatus = {
    DocumentUpload: { validationFlag: false, errorString: '' },
    ContactInfo: { validationFlag: false, errorString: '' },
    Questionnaire: { validationFlag: false, errorString: '' },
}
