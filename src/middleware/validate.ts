import {
  Injectable,
  ArgumentMetadata,
  ValidationPipe,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ValidationError } from 'class-validator';

@Injectable()
export class ValidateInputPipe extends ValidationPipe {
  constructor() {
    super({
      exceptionFactory: (validationErrors: ValidationError[] = []) => {
        return new UnprocessableEntityException(validationErrors);
      },
    });
  }

  public async transform(value: unknown, metadata: ArgumentMetadata) {
    try {
      return await super.transform(value, metadata);
    } catch (e: unknown) {
      if (e instanceof UnprocessableEntityException) {
        const response = e.getResponse() as { message?: ValidationError[] };
        if (Array.isArray(response?.message)) {
          throw new UnprocessableEntityException(
            this.handleError(response.message),
          );
        }
      }
      throw e;
    }
  }

  private handleError(errors: ValidationError[]) {
    const errorsArray: Record<string, string[]> = {};
    errors.forEach((error) => {
      if (!error.children?.length && error.constraints) {
        errorsArray[error.property] = Object.values(error.constraints);
      } else {
        error.children?.forEach((nestedError) => {
          if (nestedError.constraints) {
            errorsArray[nestedError.property] = Object.values(
              nestedError.constraints,
            );
          }
        });
      }
    });
    return errorsArray;
  }
}
