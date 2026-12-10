"""Data model for the Silo mini MVP. Amounts are integer dinars."""

import uuid
from datetime import datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def uid() -> str:
    return uuid.uuid4().hex


class TimeMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class User(TimeMixin, Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str | None] = mapped_column(String(10))
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    is_courier: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    active_org_id: Mapped[str | None] = mapped_column(ForeignKey("organizations.id", ondelete="SET NULL"))


class Organization(TimeMixin, Base):
    __tablename__ = "organizations"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(String(120))
    wilaya: Mapped[int] = mapped_column(Integer)
    is_seller: Mapped[bool] = mapped_column(Boolean, default=False)
    is_buyer: Mapped[bool] = mapped_column(Boolean, default=False)
    is_host: Mapped[bool] = mapped_column(Boolean, default=False)
    is_company: Mapped[bool] = mapped_column(Boolean, default=False)
    verification: Mapped[str] = mapped_column(String(12), default="UNVERIFIED")
    __table_args__ = (CheckConstraint("wilaya between 1 and 58"),)


class Membership(Base):
    __tablename__ = "memberships"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), primary_key=True)
    role: Mapped[str] = mapped_column(String(10))  # OWNER | MEMBER | COURIER
    org: Mapped[Organization] = relationship(lazy="joined")


class Category(Base):
    __tablename__ = "categories"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    fr: Mapped[str] = mapped_column(String(80))
    ar: Mapped[str] = mapped_column(String(80))


class Product(TimeMixin, Base):
    __tablename__ = "products"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    seller_org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    sku: Mapped[str] = mapped_column(String(60))
    name: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default="")
    brand: Mapped[str] = mapped_column(String(80), default="")
    category_id: Mapped[str] = mapped_column(ForeignKey("categories.id"))
    photo_url: Mapped[str | None] = mapped_column(String(500))
    weight_g: Mapped[int] = mapped_column(Integer, default=0)
    contents: Mapped[str] = mapped_column(String(200), default="")
    unit: Mapped[str] = mapped_column(String(20), default="piece")
    min_order_qty: Mapped[int] = mapped_column(Integer, default=1)
    show_exact_stock: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(12), default="DRAFT")  # DRAFT | PUBLISHED | ARCHIVED
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    tiers: Mapped[list["PriceTier"]] = relationship(order_by="PriceTier.min_qty", cascade="all, delete-orphan", lazy="selectin")
    seller: Mapped[Organization] = relationship(lazy="joined")
    __table_args__ = (UniqueConstraint("seller_org_id", "sku"),)


class PriceTier(Base):
    __tablename__ = "price_tiers"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    min_qty: Mapped[int] = mapped_column(Integer)
    unit_price_da: Mapped[int] = mapped_column(BigInteger)
    __table_args__ = (UniqueConstraint("product_id", "min_qty"), CheckConstraint("min_qty > 0 and unit_price_da >= 0"))


class StockLocation(TimeMixin, Base):
    __tablename__ = "stock_locations"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    kind: Mapped[str] = mapped_column(String(10), default="OWN")
    name: Mapped[str] = mapped_column(String(120))
    wilaya: Mapped[int] = mapped_column(Integer)
    commune: Mapped[str] = mapped_column(String(80))
    address: Mapped[str] = mapped_column(String(240))  # hidden until an order is confirmed


class StockLevel(Base):
    __tablename__ = "stock_levels"
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), primary_key=True)
    location_id: Mapped[str] = mapped_column(ForeignKey("stock_locations.id"), primary_key=True)
    stock_qty: Mapped[int] = mapped_column(Integer, default=0)
    reserved_qty: Mapped[int] = mapped_column(Integer, default=0)
    low_stock_at: Mapped[int] = mapped_column(Integer, default=20)
    location: Mapped[StockLocation] = relationship(lazy="joined")
    __table_args__ = (CheckConstraint("stock_qty >= 0 and reserved_qty >= 0 and reserved_qty <= stock_qty"),)


class Space(TimeMixin, Base):
    __tablename__ = "spaces"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    host_org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default="")
    photo_url: Mapped[str | None] = mapped_column(String(500))
    wilaya: Mapped[int] = mapped_column(Integer)
    commune: Mapped[str] = mapped_column(String(80))
    type: Mapped[str] = mapped_column(String(12))
    surface_m2: Mapped[int | None] = mapped_column(Integer)
    pallet_positions: Mapped[int | None] = mapped_column(Integer)
    price_per_month_da: Mapped[int] = mapped_column(BigInteger)
    services: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list)
    min_term_months: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(12), default="DRAFT")
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    host: Mapped[Organization] = relationship(lazy="joined")


class Tariff(Base):
    __tablename__ = "tariffs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    company_org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    from_wilaya: Mapped[int] = mapped_column(Integer)
    to_wilaya: Mapped[int] = mapped_column(Integer)
    fee_da: Mapped[int] = mapped_column(BigInteger)
    delay_days: Mapped[int] = mapped_column(Integer, default=2)
    company: Mapped[Organization] = relationship(lazy="joined")
    __table_args__ = (UniqueConstraint("company_org_id", "from_wilaya", "to_wilaya"),)


class Order(TimeMixin, Base):
    __tablename__ = "orders"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    number: Mapped[str] = mapped_column(String(20), unique=True)
    buyer_org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    seller_org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    company_org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    location_id: Mapped[str] = mapped_column(ForeignKey("stock_locations.id"))
    status: Mapped[str] = mapped_column(String(12), default="PLACED")
    destination: Mapped[str] = mapped_column(String(10))  # ME | CUSTOMER
    recipient_name: Mapped[str] = mapped_column(String(120))
    recipient_phone: Mapped[str] = mapped_column(String(10))
    wilaya: Mapped[int] = mapped_column(Integer)
    commune: Mapped[str] = mapped_column(String(80))
    address: Mapped[str] = mapped_column(String(240))
    landmark: Mapped[str] = mapped_column(String(160), default="")
    goods_total_da: Mapped[int] = mapped_column(BigInteger)
    delivery_fee_da: Mapped[int] = mapped_column(BigInteger)
    resale_total_da: Mapped[int | None] = mapped_column(BigInteger)
    reject_reason: Mapped[str | None] = mapped_column(String(200))
    items: Mapped[list["OrderItem"]] = relationship(cascade="all, delete-orphan", lazy="selectin")
    buyer: Mapped[Organization] = relationship(foreign_keys=[buyer_org_id], lazy="joined")
    seller: Mapped[Organization] = relationship(foreign_keys=[seller_org_id], lazy="joined")
    company: Mapped[Organization] = relationship(foreign_keys=[company_org_id], lazy="joined")
    location: Mapped[StockLocation] = relationship(lazy="joined")
    parcel: Mapped["Parcel | None"] = relationship(back_populates="order", lazy="joined", uselist=False)


class OrderItem(Base):
    __tablename__ = "order_items"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"))
    product_name: Mapped[str] = mapped_column(String(160))
    qty: Mapped[int] = mapped_column(Integer)
    unit_price_da: Mapped[int] = mapped_column(BigInteger)


class Parcel(TimeMixin, Base):
    __tablename__ = "parcels"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), unique=True)
    tracking_code: Mapped[str] = mapped_column(String(20), unique=True)
    tracking_token: Mapped[str] = mapped_column(String(32), unique=True)
    company_org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    courier_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(String(20), default="CREATED")
    failed_attempts: Mapped[int] = mapped_column(Integer, default=0)
    code_hash: Mapped[str | None] = mapped_column(String(64))
    code_attempts: Mapped[int] = mapped_column(Integer, default=0)
    code_locked: Mapped[bool] = mapped_column(Boolean, default=False)
    cod_amount_da: Mapped[int] = mapped_column(BigInteger)
    collected_da: Mapped[int | None] = mapped_column(BigInteger)
    collection_gap_reason: Mapped[str | None] = mapped_column(String(40))
    cash_received_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    order: Mapped[Order] = relationship(back_populates="parcel", lazy="joined")
    courier: Mapped[User | None] = relationship(lazy="joined")


class Event(Base):
    """Append-only (a database trigger rejects UPDATE and DELETE)."""

    __tablename__ = "events"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    entity: Mapped[str] = mapped_column(String(20))
    entity_id: Mapped[str] = mapped_column(String(32), index=True)
    action: Mapped[str] = mapped_column(String(40))
    actor_user_id: Mapped[str | None] = mapped_column(String(32))
    data: Mapped[dict | None] = mapped_column(JSON)
