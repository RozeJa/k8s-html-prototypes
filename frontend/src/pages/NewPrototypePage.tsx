import { UploadForm } from '../deploy/UploadForm';
import { PageTitle } from '../layout/PageTitle';

export function NewPrototypePage() {
  return (
    <>
      <PageTitle>Nový prototyp</PageTitle>
      <UploadForm endpoint="/api/prototypes" />
    </>
  );
}
