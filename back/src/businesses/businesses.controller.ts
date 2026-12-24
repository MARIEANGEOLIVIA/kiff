import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { mediaUrl, uuidParam } from '../common/schemas.js';
import { BUSINESS_CATEGORIES, BusinessesService, CURRENCIES } from './businesses.service.js';

const text = (max: number) => z.string().trim().max(max, `${max} caractères maximum.`);
const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);

const businessFields = {
  name: z.string().trim().min(2, 'Donnez un nom d’au moins 2 caractères.').max(80),
  category: z.enum(BUSINESS_CATEGORIES, 'Catégorie inconnue.'),
  description: text(1000),
  photo: mediaUrl.nullable(),
  cover: mediaUrl.nullable(),
  address: text(160),
  city: text(60),
  country: text(60),
  lat: lat.nullable(),
  lng: lng.nullable(),
  phone: text(30),
  website: z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Adresse web invalide.' }).max(160)]),
  hours: text(300),
  tags: z.array(text(40)).max(15, '15 centres d’intérêt maximum.'),
  currency: z.enum(CURRENCIES, 'Devise inconnue.'),
};
/** A position is both coordinates or neither. */
const samePosition = (b: { lat?: number | null; lng?: number | null }) => (b.lat === undefined) === (b.lng === undefined) && (b.lat === null) === (b.lng === null);
const createSchema = z
  .object({
    ...businessFields,
    description: businessFields.description.default(''),
    photo: businessFields.photo.default(null),
    cover: businessFields.cover.default(null),
    address: businessFields.address.default(''),
    city: businessFields.city.default(''),
    country: businessFields.country.default(''),
    lat: businessFields.lat.default(null),
    lng: businessFields.lng.default(null),
    phone: businessFields.phone.default(''),
    website: businessFields.website.default(''),
    hours: businessFields.hours.default(''),
    tags: businessFields.tags.default([]),
    currency: businessFields.currency.default('XOF'),
  })
  .refine(samePosition, 'Indiquez la latitude et la longitude.');
const updateSchema = z.object(businessFields).partial().refine(samePosition, 'Indiquez la latitude et la longitude.');

const offerFields = {
  name: z.string().trim().min(1, 'Nommez la prestation.').max(80),
  description: text(300),
  section: text(40),
  price: z.number().int('Prix invalide.').min(0, 'Prix invalide.').max(1_000_000_000),
  photo: mediaUrl.nullable(),
  available: z.boolean(),
};
const createOfferSchema = z.object({
  ...offerFields,
  description: offerFields.description.default(''),
  section: offerFields.section.default(''),
  photo: offerFields.photo.default(null),
  available: offerFields.available.default(true),
});
const updateOfferSchema = z.object(offerFields).partial();

const discoverQuery = z
  .object({
    category: z.enum(BUSINESS_CATEGORIES).optional(),
    q: z.string().trim().min(1).max(60).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
  })
  .refine((q) => (q.lat === undefined) === (q.lng === undefined), 'Indiquez la latitude et la longitude.');
const customerQuery = z.object({ customerId: z.uuid().optional() });
const messageSchema = z.object({ text: z.string().max(2000, '2000 caractères maximum.'), customerId: z.uuid().optional() });
const menuSchema = z.object({
  customerId: z.uuid(),
  title: z.string().trim().min(1, 'Donnez un titre au menu.').max(80),
  multiple: z.boolean().default(true),
  offerIds: z.array(z.uuid()).min(1, 'Choisissez au moins une prestation.').max(50),
});
const orderSchema = z.object({
  items: z
    .array(z.object({ offerId: z.uuid(), quantity: z.number().int().min(1).max(99) }))
    .min(1, 'Cochez au moins un choix.')
    .max(50),
  note: text(300).default(''),
});
const statusSchema = z.object({ status: z.enum(['accepted', 'declined']) });

/** Business pages: Découvrir, the pages followed (map), their offers and the chat with them (menus, orders). */
@Controller('businesses')
export class BusinessesController {
  constructor(private readonly businesses: BusinessesService) {}

  // Static paths first: Express matches routes in order.
  @Get('discover')
  discover(@CurrentUser('id') userId: string, @Query({ schema: discoverQuery }) q: z.infer<typeof discoverQuery>) {
    return this.businesses.discover(userId, q);
  }

  @Get('following')
  following(@CurrentUser('id') userId: string) {
    return this.businesses.following(userId);
  }

  @Get('mine')
  mine(@CurrentUser('id') userId: string) {
    return this.businesses.mine(userId);
  }

  @Get('inbox')
  inbox(@CurrentUser('id') userId: string) {
    return this.businesses.inbox(userId);
  }

  @Get('unread')
  unread(@CurrentUser('id') userId: string) {
    return this.businesses.unread(userId);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body({ schema: createSchema }) body: z.infer<typeof createSchema>) {
    return this.businesses.create(userId, body);
  }

  @Get(':id')
  findOne(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.businesses.findOne(userId, id);
  }

  @Patch(':id')
  update(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: updateSchema }) body: z.infer<typeof updateSchema>) {
    return this.businesses.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.businesses.remove(userId, id);
  }

  @Put(':id/follow')
  follow(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.businesses.follow(userId, id);
  }

  @Delete(':id/follow')
  unfollow(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.businesses.unfollow(userId, id);
  }

  @Post(':id/offers')
  addOffer(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: createOfferSchema }) body: z.infer<typeof createOfferSchema>) {
    return this.businesses.addOffer(userId, id, body);
  }

  @Patch(':id/offers/:offerId')
  updateOffer(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Param('offerId', { schema: uuidParam }) offerId: string,
    @Body({ schema: updateOfferSchema }) body: z.infer<typeof updateOfferSchema>,
  ) {
    return this.businesses.updateOffer(userId, id, offerId, body);
  }

  @Delete(':id/offers/:offerId')
  @HttpCode(204)
  async removeOffer(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Param('offerId', { schema: uuidParam }) offerId: string) {
    await this.businesses.removeOffer(userId, id, offerId);
  }

  /** The page's conversations with its customers (owner). */
  @Get(':id/conversations')
  conversations(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.businesses.conversations(userId, id);
  }

  /** One conversation: the customer's own, or, for the owner, the one with ?customerId=. */
  @Get(':id/messages')
  messages(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Query({ schema: customerQuery }) q: z.infer<typeof customerQuery>) {
    return this.businesses.messages(userId, id, q.customerId);
  }

  @Post(':id/messages')
  send(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: messageSchema }) body: z.infer<typeof messageSchema>) {
    return this.businesses.sendText(userId, id, body.text, body.customerId);
  }

  @Post(':id/menus')
  sendMenu(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: menuSchema }) body: z.infer<typeof menuSchema>) {
    return this.businesses.sendMenu(userId, id, body.customerId, body);
  }

  @Post(':id/menus/:menuId/order')
  order(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Param('menuId', { schema: uuidParam }) menuId: string,
    @Body({ schema: orderSchema }) body: z.infer<typeof orderSchema>,
  ) {
    return this.businesses.order(userId, id, menuId, body);
  }

  @Patch(':id/orders/:messageId')
  setStatus(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Param('messageId', { schema: uuidParam }) messageId: string,
    @Body({ schema: statusSchema }) body: z.infer<typeof statusSchema>,
  ) {
    return this.businesses.setOrderStatus(userId, id, messageId, body.status);
  }

  @Put(':id/read')
  read(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Query({ schema: customerQuery }) q: z.infer<typeof customerQuery>) {
    return this.businesses.read(userId, id, q.customerId);
  }
}
