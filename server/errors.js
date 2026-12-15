export class AppError extends Error {
    constructor(message, { status = 500, field = null } = {}) {
        super(message);
        this.name = this.constructor.name;
        this.status = status;
        this.field = field;
    }
}

export class ServiceError extends AppError {
    constructor(message) {
        super(message, { status: 503 });
    }
}

export class ValidationError extends AppError {
    constructor(message, field = null) {
        super(message, { status: 422, field });
    }
}

export class NotFoundError extends AppError {
    constructor(message = 'Recurso no encontrado.') {
        super(message, { status: 404 });
    }
}
