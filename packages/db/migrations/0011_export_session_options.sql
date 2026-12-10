ALTER TABLE "export_artifact" ADD COLUMN "session_options" jsonb;
--> statement-breakpoint
CREATE FUNCTION export_artifact_session_options_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.session_options IS DISTINCT FROM OLD.session_options THEN
    PERFORM bagantkd_raise('EXPORT_ARTIFACT_IMMUTABLE', 'export session options are fixed at creation');
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER export_artifact_session_options_frozen BEFORE UPDATE OF session_options ON export_artifact
FOR EACH ROW EXECUTE FUNCTION export_artifact_session_options_guard();
