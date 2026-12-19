-- The Zonal Survey Officer (ZSO): a role and the Regularization stage between
-- the Zonal Officer and the Examination Officer. Additive; plans already with the
-- Examination Officer stay there.
ALTER TYPE "OssgRole" ADD VALUE 'ZONAL_SURVEY_OFFICER';
ALTER TYPE "OssgCaseStage" ADD VALUE 'ZSO';
