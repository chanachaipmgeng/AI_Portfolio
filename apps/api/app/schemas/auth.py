from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)


class LoginResponse(BaseModel):
    accessToken: str
    tokenType: str = "bearer"
    expiresIn: int


FACE_DESCRIPTOR_DIM = 128


class FaceDescriptorRequest(BaseModel):
    descriptor: list[float] = Field(min_length=FACE_DESCRIPTOR_DIM, max_length=FACE_DESCRIPTOR_DIM)


class FaceLoginRequest(BaseModel):
    email: EmailStr
    descriptor: list[float] = Field(min_length=FACE_DESCRIPTOR_DIM, max_length=FACE_DESCRIPTOR_DIM)


class FaceStatusResponse(BaseModel):
    enrolled: bool
    enrolledAt: str | None = None
