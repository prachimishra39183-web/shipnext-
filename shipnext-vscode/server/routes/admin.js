
const express = require('express');
const prisma = require('../prisma');
const { Prisma } = require('@prisma/client');
const crypto = require('crypto');
const { decryptValue } = require('../services/kycEncryption');
const {
  authenticateToken,
  authorizeRole
} = require('../middleware/auth');
const {
  calculateShippingCharge,
  calculateDelhiveryExpress,
  calculateDelhiveryStandard,


} = require('../utils/shippingPricing');


const {
  getPincodeZone,
  getPickupAndDeliveryZones,
} = require('../utils/shippingZone');

const {
  getRefrensAccessToken,
  getRefrensInvoices,
  createRefrensInvoice,
} = require('../services/refrensService');

const router = express.Router();

// ==========================================
// REFRENS INVOICE CONNECTION TEST
// ==========================================
router.get(
  '/refrens/invoices-test',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const result = await getRefrensInvoices();

      return res.json({
        success: true,
        connected: true,
        message: 'Refrens invoice API is accessible.',
        totalInvoices: result.total,
        latestInvoice: result.invoices[0] || null,
      });
    } catch (error) {
      console.error('Refrens invoice test failed:', error.message);

      return res.status(502).json({
        success: false,
        connected: false,
        message: error.message,
      });
    }
  }
);


// GET ALL REGISTERED CUSTOMERS
router.get(
  '/customers',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const customers = await prisma.user.findMany({
        where: {
          role: 'CUSTOMER',
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          createdAt: true,
          deactivatedUntil: true,
wallet: {
  select: {
    balance: true,
  },
},     
customerDocuments: {
  select: {
    id: true,
    documentType: true,
    originalName: true,
    mimeType: true,
    fileSize: true,
    verificationStatus: true,
    reviewedAt: true,
    rejectionReason: true,
    createdAt: true,
  }
}
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      return res.json({
        success: true,
        totalCustomers: customers.length,
        customers,
      });
    } catch (error) {
      console.error('Admin customers error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve customers.',
      });
    }
  }
);
// ACTIVATE / DEACTIVATE / TEMPORARILY DEACTIVATE CUSTOMER
router.patch(
  '/customers/:customerId/status',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { action, durationHours } = req.body;
      const { customerId } = req.params;

      const customer = await prisma.user.findFirst({
        where: {
          id: customerId,
          role: 'CUSTOMER',
        },
        select: {
          id: true,
        },
      });

      if (!customer) {
        return res.status(404).json({
          success: false,
          message: 'Customer account not found.',
        });
      }

      let data = {};

      if (action === 'ACTIVATE') {
        data = {
          isActive: true,
          deactivatedUntil: null,
        };
      } else if (action === 'DEACTIVATE') {
        data = {
          isActive: false,
          deactivatedUntil: null,
        };
      } else if (action === 'TEMPORARY_DEACTIVATE') {
        const allowedDurations = [24, 168, 720];

        if (!allowedDurations.includes(Number(durationHours))) {
          return res.status(400).json({
            success: false,
            message: 'Choose 24 hours, 7 days, or 30 days.',
          });
        }

        const deactivatedUntil = new Date();
        deactivatedUntil.setHours(
          deactivatedUntil.getHours() + Number(durationHours)
        );

        data = {
          isActive: false,
          deactivatedUntil,
        };
      } else {
        return res.status(400).json({
          success: false,
          message: 'Invalid account action.',
        });
      }

      const updatedCustomer = await prisma.user.update({
        where: { id: customerId },
        data,
        select: {
          id: true,
          isActive: true,
          deactivatedUntil: true,
        },
      });

      return res.json({
        success: true,
        message: 'Customer account updated successfully.',
        customer: updatedCustomer,
      });
    } catch (error) {
      console.error('Customer account control error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to update customer account.',
      });
    }
  }
);

// APPROVE OR REJECT CUSTOMER KYC DOCUMENT — ADMIN ONLY
router.patch(
  '/customers/:customerId/documents/:documentType/review',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { customerId, documentType } = req.params;
      const { action, rejectionReason } = req.body;

      const allowedTypes = [
        'AADHAAR',
        'PAN',
        'CANCELLED_CHEQUE',
      ];

      if (!allowedTypes.includes(documentType)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid document type.',
        });
      }

      if (!['APPROVE', 'REJECT'].includes(action)) {
        return res.status(400).json({
          success: false,
          message: 'Action must be APPROVE or REJECT.',
        });
      }

      if (
        action === 'REJECT' &&
        (!rejectionReason || !rejectionReason.trim())
      ) {
        return res.status(400).json({
          success: false,
          message: 'A rejection reason is required.',
        });
      }

      const document = await prisma.customerDocument.findUnique({
        where: {
          customerId_documentType: {
            customerId,
            documentType,
          },
        },
        select: {
          id: true,
        },
      });

      if (!document) {
        return res.status(404).json({
          success: false,
          message: 'Customer document not found.',
        });
      }

      const updatedDocument = await prisma.customerDocument.update({
        where: {
          id: document.id,
        },
        data: {
          verificationStatus:
            action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          reviewedAt: new Date(),
          reviewedById: req.user.userId,
          rejectionReason:
            action === 'REJECT'
              ? rejectionReason.trim()
              : null,
        },
        select: {
          id: true,
          documentType: true,
          verificationStatus: true,
          reviewedAt: true,
          rejectionReason: true,
        },
      });

      return res.json({
        success: true,
        message:
          action === 'APPROVE'
            ? 'KYC document approved successfully.'
            : 'KYC document rejected successfully.',
        document: updatedDocument,
      });
    } catch (error) {
      console.error('KYC document review error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to update KYC document status.',
      });
    }
  }
);
// VIEW CUSTOMER KYC DOCUMENT — ADMIN ONLY
router.get(
  '/customers/:customerId/documents/:documentType',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { customerId, documentType } = req.params;

      const allowedTypes = [
        'AADHAAR',
        'PAN',
        'CANCELLED_CHEQUE'
      ];

      if (!allowedTypes.includes(documentType)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid document type.'
        });
      }

      const document = await prisma.customerDocument.findUnique({
        where: {
          customerId_documentType: {
            customerId,
            documentType
          }
        }
      });

      if (!document) {
        return res.status(404).json({
          success: false,
          message: 'Customer document not found.'
        });
      }

      const key = Buffer.from(
        process.env.KYC_ENCRYPTION_KEY || '',
        'base64'
      );

      if (key.length !== 32) {
        throw new Error('Invalid KYC encryption key.');
      }

      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(document.encryptionIv, 'hex')
      );

      decipher.setAuthTag(
        Buffer.from(document.authTag, 'hex')
      );

      const decryptedData = Buffer.concat([
        decipher.update(document.encryptedData),
        decipher.final()
      ]);

      res.set({
        'Content-Type': document.mimeType,
        'Content-Disposition': 'inline',
        'Content-Length': decryptedData.length,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff'
      });

      return res.send(decryptedData);

    } catch (error) {
      console.error('Admin KYC document error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve customer document.'
      });
    }
  }
);

// GET ALL SHIPMENTS
router.get(
  '/shipments',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const shipments = await prisma.shipment.findMany({
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true
            }
          }
        },
        orderBy: {
          createdAt: 'desc'
        }
      });

      const stats = {
        total: shipments.length,
        inTransit: shipments.filter(
          shipment => shipment.status === 'IN_TRANSIT'
        ).length,
        delivered: shipments.filter(
          shipment => shipment.status === 'DELIVERED'
        ).length,
        pending: shipments.filter(
          shipment => shipment.status === 'PENDING'
        ).length
      };

      return res.json({
        success: true,
        stats,
        totalShipments: shipments.length,
        shipments
      });

    } catch (error) {
      console.error('Admin shipments error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve shipments.'
      });
    }
  }
);


router.get(
  '/wallets',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const [customers, walletTotals, transactionGroups, totalTransactions] =
        await Promise.all([
          prisma.user.findMany({
            where: {
              role: 'CUSTOMER',
            },
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              isActive: true,
              wallet: {
                select: {
                  id: true,
                  balance: true,
                },
              },
            },
            orderBy: {
              createdAt: 'desc',
            },
          }),

          prisma.wallet.aggregate({
            _sum: {
              balance: true,
            },
          }),

          prisma.walletTransaction.groupBy({
            by: ['type'],
            _sum: {
              amount: true,
            },
          }),

          prisma.walletTransaction.count(),
        ]);

      const amounts = {};

      transactionGroups.forEach((group) => {
        amounts[group.type] = group._sum.amount || new Prisma.Decimal(0);
      });

      const totalCredits = (amounts.CREDIT || new Prisma.Decimal(0))
        .plus(amounts.REFUND || new Prisma.Decimal(0))
        .toString();

      const totalDebits = (
        amounts.DEBIT || new Prisma.Decimal(0)
      ).toString();

      const wallets = customers.map((customer) => ({
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        isActive: customer.isActive,
        walletId: customer.wallet?.id || null,
        balance: customer.wallet?.balance.toString() || '0.00',
      }));

      return res.json({
        success: true,
        stats: {
          totalCustomers: wallets.length,
          totalWalletBalance:
            walletTotals._sum.balance?.toString() || '0.00',
          totalCredits,
          totalDebits,
          totalTransactions,
        },
        wallets,
      });
    } catch (error) {
      console.error('Admin wallet error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve customer wallet records.',
      });
    }
  }
);
// GET ALL WALLET TRANSACTIONS (ADMIN)
router.get(
  '/wallet-transactions',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const transactions = await prisma.walletTransaction.findMany({
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
        take: 100,
      });

      return res.json({
        success: true,
        transactions: transactions.map((transaction) => ({
          id: transaction.id,
          customer: transaction.user.name,
          email: transaction.user.email,
          phone: transaction.user.phone,
          type: transaction.type,
          amount: transaction.amount.toString(),
          description: transaction.description,
          reference: transaction.reference,
          createdAt: transaction.createdAt,
        })),
      });
    } catch (error) {
      console.error('Admin wallet transactions error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve wallet transactions.',
      });
    }
  }
);

// GET ALL CUSTOMER ENQUIRIES (ADMIN)
router.get(
  '/enquiries',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const search = req.query.search?.trim();

      const where = search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search } },
              { message: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {};

      const [enquiries, total, resolved, newCount] = await Promise.all([
        prisma.enquiry.findMany({
          where,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.enquiry.count(),
        prisma.enquiry.count({ where: { isResolved: true } }),
        prisma.enquiry.count({ where: { isResolved: false } }),
      ]);

      return res.json({
        success: true,
        stats: {
          total,
          new: newCount,
          inProgress: 0,
          resolved,
        },
        enquiries,
      });
    } catch (error) {
      console.error('Admin enquiries error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve enquiries.',
      });
    }
  }
);

// MARK ENQUIRY AS RESOLVED OR UNRESOLVED (ADMIN)
router.patch(
  '/enquiries/:id/resolve',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { isResolved } = req.body;

      if (typeof isResolved !== 'boolean') {
        return res.status(400).json({
          success: false,
          message: 'A valid resolution status is required.',
        });
      }

      const enquiry = await prisma.enquiry.update({
        where: { id: req.params.id },
        data: { isResolved },
      });

      return res.json({
        success: true,
        message: 'Enquiry status updated successfully.',
        enquiry,
      });
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({
          success: false,
          message: 'Enquiry not found.',
        });
      }

      console.error('Update enquiry error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to update enquiry status.',
      });
    }
  }
);

// UPDATE SHIPMENT STATUS, CREATE NOTIFICATION
// AND AUTOMATICALLY REFUND WALLET ON CANCELLATION
router.patch(
  '/shipments/:id/status',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { status } = req.body;
      const { id } = req.params;

      const validStatuses = [
        'PENDING',
        'CONFIRMED',
        'PICKED_UP',
        'IN_TRANSIT',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'CANCELLED',
        'RTO',
      ];

      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid shipment status.',
        });
      }

      const notificationDetails = {
        PENDING: {
          title: 'Shipment Pending',
          message: 'Your shipment is currently pending confirmation.',
          type: 'BOOKING',
        },
        CONFIRMED: {
          title: 'Booking Confirmed',
          message: 'Your shipment booking has been confirmed successfully.',
          type: 'BOOKING',
        },
        PICKED_UP: {
          title: 'Parcel Picked Up',
          message: 'Your parcel has been picked up.',
          type: 'PICKUP',
        },
        IN_TRANSIT: {
          title: 'Shipment In Transit',
          message: 'Your parcel is moving through our delivery network.',
          type: 'TRANSIT',
        },
        OUT_FOR_DELIVERY: {
          title: 'Out for Delivery',
          message: 'Your parcel is out for delivery.',
          type: 'DELIVERY',
        },
        DELIVERED: {
          title: 'Shipment Delivered',
          message: 'Your parcel has been delivered successfully.',
          type: 'DELIVERED',
        },
        CANCELLED: {
          title: 'Shipment Cancelled',
          message: 'Your shipment has been cancelled.',
          type: 'SHIPMENT',
        },
        RTO: {
          title: 'Shipment Return Initiated',
          message: 'Your shipment is being returned to the sender.',
          type: 'SHIPMENT',
        },
      };

      const result = await prisma.$transaction(
        async (tx) => {
          const shipment = await tx.shipment.findUnique({
            where: { id },
          });

          if (!shipment) {
            throw new Error('SHIPMENT_NOT_FOUND');
          }

          let refundIssued = false;
          let refundAmount = '0.00';
 

let rtoChargeIssued = false;
let rtoChargeAmount = '0.00';
let companyCreditIssued = false;

// AUTOMATIC RTO WALLET SETTLEMENT
if (status === 'RTO' && shipment.status !== 'RTO') {
  const rtoDebitReference = `RTO-DEBIT-${shipment.id}`;
  const rtoCreditReference = `RTO-CREDIT-${shipment.id}`;

  // Check whether RTO settlement was already completed.
  const existingRtoDebit = await tx.walletTransaction.findUnique({
    where: { reference: rtoDebitReference },
  });

  const existingCompanyCredit =
    await tx.companyWalletTransaction.findUnique({
      where: { reference: rtoCreditReference },
    });

  if (Boolean(existingRtoDebit) !== Boolean(existingCompanyCredit)) {
    throw new Error('RTO_SETTLEMENT_INCONSISTENT');
  }

  if (!existingRtoDebit) {
    {
  const amount = shipment.shippingCharge;

      if (amount.lessThanOrEqualTo(0)) {
        throw new Error('INVALID_RTO_CHARGE');
      }

      const customerWallet = await tx.wallet.findUnique({
        where: { userId: shipment.customerId },
      });

      if (!customerWallet) {
        throw new Error('CUSTOMER_WALLET_NOT_FOUND');
      }

      if (customerWallet.balance.lessThan(amount)) {
        throw new Error('INSUFFICIENT_RTO_BALANCE');
      }

      // Find or create the dedicated ShipNext company wallet.
      const companyWallet = await tx.companyWallet.upsert({
  where: {
    id: 'SHIPNEXT_MAIN_WALLET',
  },
  update: {},
  create: {
    id: 'SHIPNEXT_MAIN_WALLET',
    companyName: 'ShipNext',
    balance: 0,
  },
});

      const customerBefore = customerWallet.balance;
      const customerAfter = customerBefore.minus(amount);

      const companyBefore = companyWallet.balance;
      const companyAfter = companyBefore.plus(amount);

      // Debit customer wallet.
      await tx.wallet.update({
        where: { id: customerWallet.id },
        data: { balance: customerAfter },
      });

      await tx.walletTransaction.create({
        data: {
          userId: shipment.customerId,
          walletId: customerWallet.id,
          type: 'DEBIT',
          amount,
          description: `RTO Charge - ${shipment.trackingId}`,
          reference: rtoDebitReference,
          balanceBefore: customerBefore,
          balanceAfter: customerAfter,
          reason: 'RTO charge equal to forward shipping charge',
          performedByAdminId: req.user.userId,
        },
      });

      // Credit ShipNext company wallet.
      await tx.companyWallet.update({
        where: { id: companyWallet.id },
        data: { balance: companyAfter },
      });

      await tx.companyWalletTransaction.create({
        data: {
          walletId: companyWallet.id,
          type: 'CREDIT',
          amount,
          description: `RTO Settlement - ${shipment.trackingId}`,
          reference: rtoCreditReference,
          balanceBefore: companyBefore,
          balanceAfter: companyAfter,
          reason: 'RTO charge received from customer',
        },
      });

      rtoChargeIssued = true;
      companyCreditIssued = true;
      rtoChargeAmount = amount.toString();
    }
  }
}

          // AUTOMATIC WALLET REFUND ON CANCELLATION
          if (status === 'CANCELLED') {
            const refundReference =
              `REFUND-SHIPMENT-${shipment.trackingId}`;

            // Find the original wallet booking debit.
            const originalDebit =
              await tx.walletTransaction.findUnique({
                where: {
                  reference: `SHIPMENT-${shipment.trackingId}`,
                },
              });

            // COD shipments have no original wallet debit.
            // Therefore, they are automatically excluded.
            if (originalDebit) {
              // Check whether this shipment was already refunded.
              const existingRefund =
                await tx.walletTransaction.findUnique({
                  where: {
                    reference: refundReference,
                  },
                });

              if (!existingRefund) {
                if (originalDebit.type !== 'DEBIT') {
                  throw new Error('INVALID_ORIGINAL_DEBIT');
                }

                const wallet = await tx.wallet.findUnique({
                  where: {
                    userId: shipment.customerId,
                  },
                });

                if (!wallet) {
                  throw new Error('CUSTOMER_WALLET_NOT_FOUND');
                }

                const amount = originalDebit.amount;

                if (Number(amount) <= 0) {
                  throw new Error('INVALID_REFUND_AMOUNT');
                }

                const balanceBefore = wallet.balance;
                const balanceAfter = balanceBefore.plus(amount);

                // Update wallet balance.
                await tx.wallet.update({
                  where: {
                    id: wallet.id,
                  },
                  data: {
                    balance: balanceAfter,
                  },
                });

                // Create one unique refund transaction.
                await tx.walletTransaction.create({
                  data: {
                    userId: shipment.customerId,
                    walletId: wallet.id,
                    type: 'CREDIT',
                    amount,
                    description:
                      `Automatic wallet refund for cancelled shipment - ${shipment.trackingId}`,
                    reference: refundReference,
                    balanceBefore,
                    balanceAfter,
                    reason: 'Shipment cancellation refund',
                    performedByAdminId: req.user.userId,
                  },
                });

                refundIssued = true;
                refundAmount = amount.toString();
              }
            }
          }

          // UPDATE SHIPMENT STATUS.
          const statusChanged = shipment.status !== status;

          const updatedShipment = statusChanged
            ? await tx.shipment.update({
                where: { id },
                data: {
                  status,
                  ...(status === 'CANCELLED'
                    ? { cancelledAt: new Date() }
                    : {}),
                },
              })
            : shipment;

          // CREATE NOTIFICATION ONLY WHEN STATUS CHANGES.
          let notificationCreated = false;

          if (statusChanged) {
            const details = notificationDetails[status];

            await tx.notification.create({
              data: {
                userId: shipment.customerId,
                title: details.title,
                message: details.message,
                type: details.type,
                trackingId: shipment.trackingId,
              },
            });

            notificationCreated = true;
          }

          return {
  shipment: updatedShipment,
  refundIssued,
  refundAmount,
  rtoChargeIssued,
  rtoChargeAmount,
  companyCreditIssued,
  notificationCreated,
};
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        }
      );

      
return res.json({
  success: true,
  message: result.rtoChargeIssued
    ? `Shipment marked RTO. ₹${result.rtoChargeAmount} deducted from customer wallet and credited to ShipNext wallet.`
    : result.refundIssued
      ? `Shipment cancelled. ₹${result.refundAmount} refunded to customer wallet.`
      : status === 'CANCELLED'
        ? 'Shipment cancelled. No new wallet refund was required.'
        : 'Shipment status updated successfully.',
  shipment: result.shipment,
  refundIssued: result.refundIssued,
  refundAmount: result.refundAmount,
  rtoChargeIssued: result.rtoChargeIssued,
  rtoChargeAmount: result.rtoChargeAmount,
  companyCreditIssued: result.companyCreditIssued,
  notificationCreated: result.notificationCreated,
});


    } catch (error) {
      if (error.message === 'SHIPMENT_NOT_FOUND') {
        return res.status(404).json({
          success: false,
          message: 'Shipment not found.',
        });
      }

      if (error.message === 'CUSTOMER_WALLET_NOT_FOUND') {
        return res.status(400).json({
          success: false,
          message: 'Customer wallet not found. Refund was not processed.',
        });
      }

      if (
        error.message === 'INVALID_ORIGINAL_DEBIT' ||
        error.message === 'INVALID_REFUND_AMOUNT'
      ) {
        return res.status(400).json({
          success: false,
          message: 'Original shipment payment is invalid. Refund was not processed.',
        });
      }
     if (error.message === 'INSUFFICIENT_RTO_BALANCE') {
  return res.status(400).json({
    success: false,
    message: 'Insufficient wallet balance. Please recharge your wallet before marking this shipment as RTO.',
  });
}

if (
  error.message === 'INVALID_RTO_CHARGE' ||
  error.message === 'RTO_SETTLEMENT_INCONSISTENT'
) {
  return res.status(400).json({
    success: false,
    message: 'RTO settlement could not be completed. Please contact support.',
  });
}
      console.error('Update shipment status and refund error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to update shipment status or process refund.',
      });
    }
  }
);


// GET COMPLETED CUSTOMER WALLET RECHARGES — ADMIN VIEW ONLY
router.get(
  '/wallet-recharge-requests',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const requests = await prisma.walletRechargeRequest.findMany({
        where: {
          status: 'COMPLETED',
        },
        select: {
          id: true,
          userId: true,
          amount: true,
          upiReference: true,
          razorpayPaymentId: true,
          paymentMethod: true,
          status: true,
          createdAt: true,
          user: {
            select: {
              name: true,
              email: true,
              phone: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      return res.json({
        success: true,
        requests: requests.map((request) => ({
          id: request.id,
          customerId: request.userId,
          customer: request.user.name,
          email: request.user.email,
          phone: request.user.phone,
          amount: request.amount.toString(),
          paymentMethod: request.paymentMethod,
          status: request.status,
          reference: request.razorpayPaymentId || request.upiReference,
          createdAt: request.createdAt,
        })),
      });
    } catch (error) {
      console.error('Admin recharge requests error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve completed payments.',
      });
    }
  }
);


// VIEW PAYMENT PROOF — ADMIN ONLY
router.get(
  '/wallet-recharge-requests/:id/proof',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const request = await prisma.walletRechargeRequest.findUnique({
        where: { id: req.params.id },
        select: {
          proofEncryptedData: true,
          proofEncryptionIv: true,
          proofAuthTag: true,
          proofMimeType: true,
          proofOriginalName: true,
        },
      });

      if (
        !request ||
        !request.proofEncryptedData ||
        !request.proofEncryptionIv ||
        !request.proofAuthTag
      ) {
        return res.status(404).json({
          success: false,
          message: 'Payment document not found.',
        });
      }

      const allowedTypes = [
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf',
      ];

      if (!allowedTypes.includes(request.proofMimeType)) {
        return res.status(400).json({
          success: false,
          message: 'Unsupported payment document type.',
        });
      }

      const key = Buffer.from(
        process.env.KYC_ENCRYPTION_KEY || '',
        'base64'
      );

      if (key.length !== 32) {
        throw new Error('Invalid payment proof encryption key.');
      }

      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(request.proofEncryptionIv, 'hex')
      );

      decipher.setAuthTag(
        Buffer.from(request.proofAuthTag, 'hex')
      );

      const decryptedData = Buffer.concat([
        decipher.update(request.proofEncryptedData),
        decipher.final(),
      ]);

      res.set({
        'Content-Type': request.proofMimeType,
        'Content-Disposition': 'inline',
        'Content-Length': decryptedData.length,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });

      return res.send(decryptedData);
    } catch (error) {
      console.error('Admin payment proof error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to open payment document.',
      });
    }
  }
);

// ==========================================
// CHILD ACCOUNT MANAGEMENT — ADMIN ONLY
// ==========================================

// GET ALL CHILD ACCOUNTS
router.get(
  '/child-accounts',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const children = await prisma.childAccount.findMany({
        include: {
          parent: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return res.json({
        success: true,
        total: children.length,
        children,
      });
    } catch (error) {
      console.error('Admin child accounts error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve child accounts.',
      });
    }
  }
);

// CREATE CHILD ACCOUNT
router.post(
  '/child-accounts',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const {
        parentId,
        accountName,
        branchName,
        branchCode,
        contactPerson,
        email,
        phone,
        address,
        city,
        state,
        pincode,
        dailyShipmentLimit,
        dailyWalletLimit,
      } = req.body;

      if (
        !parentId ||
        !accountName ||
        !branchName ||
        !branchCode ||
        !contactPerson ||
        !email ||
        !phone ||
        !address ||
        !city ||
        !state ||
        !pincode
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please provide all required child account details.',
        });
      }

      const parent = await prisma.user.findFirst({
        where: {
          id: parentId,
          role: 'CUSTOMER',
        },
      });

      if (!parent) {
        return res.status(404).json({
          success: false,
          message: 'Parent customer account not found.',
        });
      }

      const child = await prisma.childAccount.create({
        data: {
          parentId,
          accountName: accountName.trim(),
          branchName: branchName.trim(),
          branchCode: branchCode.trim().toUpperCase(),
          contactPerson: contactPerson.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          address: address.trim(),
          city: city.trim(),
          state: state.trim(),
          pincode: pincode.trim(),
          dailyShipmentLimit:
            dailyShipmentLimit === '' || dailyShipmentLimit == null
              ? null
              : Number(dailyShipmentLimit),
          dailyWalletLimit:
            dailyWalletLimit === '' || dailyWalletLimit == null
              ? null
              : dailyWalletLimit,
          status: 'INACTIVE',
        },
      });

      return res.status(201).json({
        success: true,
        message: 'Child account created successfully. Activate it after setup.',
        child,
      });
    } catch (error) {
      if (error.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'This branch code already exists for this parent account.',
        });
      }

      console.error('Create child account error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to create child account.',
      });
    }
  }
);

// UPDATE CHILD ACCOUNT DETAILS
router.patch(
  '/child-accounts/:id',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const allowedFields = [
        'accountName',
        'branchName',
        'branchCode',
        'contactPerson',
        'email',
        'phone',
        'address',
        'city',
        'state',
        'pincode',
        'dailyShipmentLimit',
        'dailyWalletLimit',
      ];

      const data = {};

      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          data[field] = req.body[field];
        }
      }

      if (data.branchCode) {
        data.branchCode = data.branchCode.trim().toUpperCase();
      }

      if (data.email) {
        data.email = data.email.trim().toLowerCase();
      }

      const child = await prisma.childAccount.update({
        where: { id: req.params.id },
        data,
      });

      return res.json({
        success: true,
        message: 'Child account updated successfully.',
        child,
      });
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({
          success: false,
          message: 'Child account not found.',
        });
      }

      if (error.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'Branch code already exists for this parent.',
        });
      }

      console.error('Update child account error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to update child account.',
      });
    }
  }
);

// ACTIVATE / DEACTIVATE / SUSPEND CHILD ACCOUNT
router.patch(
  '/child-accounts/:id/status',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { status } = req.body;

      const validStatuses = [
        'ACTIVE',
        'INACTIVE',
        'SUSPENDED',
      ];

      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: 'Status must be ACTIVE, INACTIVE, or SUSPENDED.',
        });
      }

      const child = await prisma.childAccount.update({
        where: { id: req.params.id },
        data: { status },
      });

      return res.json({
        success: true,
        message: `Child account status changed to ${status}.`,
        child,
      });
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({
          success: false,
          message: 'Child account not found.',
        });
      }

      console.error('Child account status error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to update child account status.',
      });
    }
  }
);

// ==========================================
// SHIPMENT RATE APPROVAL — ADMIN ONLY
// ==========================================

// GET SHIPMENTS AWAITING RATE APPROVAL
router.get(
  '/rate-approvals',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const drafts = await prisma.shipmentDraft.findMany({
        where: {
          rateApprovalStatus: 'PENDING',
        },
        select: {
          id: true,
          customerId: true,
          pickupName: true,
          pickupPincode: true,
          deliveryName: true,
          deliveryPincode: true,
          pickupCity: true,
          deliveryCity: true,
          weightGrams: true,
          paymentMode: true,
          codAmount: true,
          shippingMode: true,
          productValue: true,

          shipNextRate: true,
          delhiveryExpressRate: true,
          delhiveryStandardRate: true,
         
          rateApprovalStatus: true,
          createdAt: true,

          customer: {
            select: {
              name: true,
              email: true,
              phone: true,
              companyName: true,
            },
          },
        },
        orderBy: {
          createdAt: 'asc',
        },
      });

      return res.json({
        success: true,
        total: drafts.length,
        drafts: drafts.map((draft) => ({
          ...draft,
          weightKg: Number(draft.weightGrams) / 1000,
          shipNextRate: draft.shipNextRate?.toString() ?? null,
          delhiveryExpressRate:
            draft.delhiveryExpressRate?.toString() ?? null,
          delhiveryStandardRate:
            draft.delhiveryStandardRate?.toString() ?? null,
          productValue: draft.productValue?.toString() ?? null,
          codAmount: draft.codAmount?.toString() ?? null,
        })),
      });
    } catch (error) {
      console.error('Admin rate approval list error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve shipment rate approvals.',
      });
    }
  }
);
// CALCULATE ALL THREE RATES FOR ADMIN
router.post(
  '/rate-approvals/:draftId/calculate',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { expressZone, standardZone } = req.body;
      const { draftId } = req.params;

      const validExpressZones = ['A', 'B', 'C', 'D', 'E', 'F'];

      const validStandardZones = [
        'A', 'B', 'C1', 'C2', 'D1', 'D2', 'E', 'F',
      ];

      if (!validExpressZones.includes(expressZone)) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid Delhivery Express zone.',
        });
      }

      if (!validStandardZones.includes(standardZone)) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid Delhivery Standard zone.',
        });
      }

      const draft = await prisma.shipmentDraft.findUnique({
        where: { id: draftId },
      });

      if (!draft) {
        return res.status(404).json({
          success: false,
          message: 'Shipment draft not found.',
        });
      }

      if (draft.rateApprovalStatus !== 'PENDING') {
        return res.status(409).json({
          success: false,
          message: 'Only pending shipments can have rates calculated.',
        });
      }

      // VALIDATE WEIGHT
      const weightGrams = Number(draft.weightGrams);
      const weightKg = weightGrams / 1000;

      if (!Number.isFinite(weightKg) || weightKg < 0.5) {
        return res.status(400).json({
          success: false,
          message: 'Minimum shipment weight is 500 grams.',
        });
      }

      // FIND SERVICEABILITY RECORDS FOR SHIPNEXT ZONE
      const isAirMode =
        draft.shippingMode === 'AIR' ||
        draft.shippingMode === 'AIR';
         if (!draft.shippingMode) {
  return res.status(400).json({
    success: false,
    message: 'This shipment has no shipping mode. Please ask the customer to select a shipping mode and request rate approval again.',
  });
}
      const locationRecords =
        await prisma.courierPincodeServiceability.findMany({
          where: {
            pincode: {
              in: [
                draft.pickupPincode,
                draft.deliveryPincode,
              ],
            },
            ...(isAirMode ? { courier: 'SKYKING' } : {}),
          },
        });

      let pickup;
      let delivery;

      if (isAirMode) {
        pickup = locationRecords.find(
          (item) =>
            item.courier === 'SKYKING' &&
            item.pincode === draft.pickupPincode
        );

        delivery = locationRecords.find(
          (item) =>
            item.courier === 'SKYKING' &&
            item.pincode === draft.deliveryPincode
        );

        if (
          pickup?.firstMile !== true ||
          delivery?.lastMile !== true
        ) {
          return res.status(404).json({
            success: false,
            message:
              'Skyking Air requires First Mile at pickup and Last Mile at delivery.',
          });
        }
      } else {
        const matchingCourier = locationRecords.find((item) =>
          locationRecords.some(
            (other) =>
              other.courier === item.courier &&
              other.pincode === draft.deliveryPincode
          ) &&
          item.pincode === draft.pickupPincode
        );

        if (!matchingCourier) {
          return res.status(404).json({
            success: false,
            message:
              'Unable to determine ShipNext serviceability for this route.',
          });
        }

        pickup = matchingCourier;

        delivery = locationRecords.find(
          (item) =>
            item.courier === matchingCourier.courier &&
            item.pincode === draft.deliveryPincode
        );
      }

      // SHIPNEXT STANDARD — EXISTING PRICING LOGIC
     const {
  pickupZone,
  deliveryZone,
} = await getPickupAndDeliveryZones(
  draft.pickupPincode,
  draft.deliveryPincode
);

const pricingMode = String(draft.shippingMode).endsWith('_AIR')
  ? 'AIR'
  : 'SURFACE';

const shipNextCharge = calculateShippingCharge(
  deliveryZone,
  pricingMode,
  weightKg
);

      // DELHIVERY EXPRESS — EXCEL TARIFF
      const expressRate = calculateDelhiveryExpress(
        weightGrams,
        expressZone
      );

      // DELHIVERY STANDARD — EXCEL TARIFF
      const standardRate = calculateDelhiveryStandard(
        weightGrams,
        standardZone
      );

      // SAVE ALL THREE RATES
      const updatedDraft = await prisma.shipmentDraft.update({
        where: { id: draftId },
        data: {
          shipNextRate: shipNextCharge.total,
          delhiveryExpressRate: expressRate,
          delhiveryStandardRate: standardRate,
          shippingMode: draft.shippingMode,
        },
        select: {
          id: true,
          shipNextRate: true,
          delhiveryExpressRate: true,
          delhiveryStandardRate: true,
          rateApprovalStatus: true,
        },
      });

      return res.json({
        success: true,
        message: 'All three shipping rates calculated successfully.',
        rates: {
          shipNext: updatedDraft.shipNextRate,
          delhiveryExpress: updatedDraft.delhiveryExpressRate,
          delhiveryStandard: updatedDraft.delhiveryStandardRate,
        },
      });
    } catch (error) {
      console.error('Admin rate calculation error:', error);

      return res.status(400).json({
        success: false,
        message: error.message || 'Unable to calculate shipping rates.',
      });
    }
  }
);

// APPROVE ONE OF THE THREE SHIPPING RATES
router.patch(
  '/rate-approvals/:draftId',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { selectedRateOption } = req.body;
      const { draftId } = req.params;

      const rateFields = {
        SHIPNEXT: 'shipNextRate',
        DELHIVERY_EXPRESS: 'delhiveryExpressRate',
        DELHIVERY_STANDARD: 'delhiveryStandardRate',
      };

      const rateField = rateFields[selectedRateOption];

      if (!rateField) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid shipping rate option.',
        });
      }

      const draft = await prisma.shipmentDraft.findUnique({
        where: { id: draftId },
      });

      if (!draft) {
        return res.status(404).json({
          success: false,
          message: 'Shipment draft not found.',
        });
      }

      if (draft.rateApprovalStatus !== 'PENDING') {
        return res.status(409).json({
          success: false,
          message: 'This shipment rate has already been approved.',
        });
      }

      const selectedRate = draft[rateField];

      if (
        selectedRate === null ||
        selectedRate === undefined ||
        !Number.isFinite(Number(selectedRate)) ||
        Number(selectedRate) <= 0
      ) {
        return res.status(409).json({
          success: false,
          message: 'The selected rate has not been calculated yet. Please calculate all three rates first.',
        });
      }

      const updatedDraft = await prisma.shipmentDraft.update({
        where: { id: draftId },
        data: {
          rateApprovalStatus: 'APPROVED',
          selectedRateOption,
          approvedShippingCharge: selectedRate,
          rateApprovedById: req.user.userId,
          rateApprovedAt: new Date(),
        },
        select: {
          id: true,
          rateApprovalStatus: true,
          selectedRateOption: true,
          approvedShippingCharge: true,
          rateApprovedById: true,
          rateApprovedAt: true,
        },
      });

      return res.json({
        success: true,
        message: 'Shipping rate approved successfully.',
        approval: {
          ...updatedDraft,
          approvedShippingCharge:
            updatedDraft.approvedShippingCharge.toString(),
        },
      });
    } catch (error) {
      console.error('Admin rate approval error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to approve shipping rate.',
      });
    }
  }
);

// ==========================================
// REFRENS API CONNECTION TEST — ADMIN ONLY
// ==========================================
router.get(
  '/refrens/test',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const result = await getRefrensAccessToken();

      return res.json({
        success: true,
        connected: true,
        message: 'Refrens API connection successful.',
        appName: result.appName
      });
    } catch (error) {
      console.error('Refrens connection test failed:', error.message);

      return res.status(502).json({
        success: false,
        connected: false,
        message: 'Unable to connect to Refrens. Please check API credentials and account API access.'
      });
    }
  }
);


// ==========================================
// REFRENS INVOICE PREVIEW — NO INVOICE CREATED
// ==========================================
router.get(
  '/refrens/preview/:invoiceId',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const invoice = await prisma.shipmentInvoice.findUnique({
        where: { id: req.params.invoiceId },
        include: {
          customer: {
            select: {
              name: true,
              email: true,
              companyName: true,
              gstNumberEncrypted: true,
            },
          },
          shipment: {
            select: {
              docketNumber: true,
            },
          },
        },
      });

      if (!invoice) {
        return res.status(404).json({
          success: false,
          message: 'ShipNext invoice not found.',
        });
      }

      let customerGst = null;

      try {
        customerGst = decryptValue(
          invoice.customer.gstNumberEncrypted
        ) || null;
      } catch (error) {
        console.error('Preview GST decryption failed:', error.message);
      }

      return res.json({
        success: true,
        preview: {
          invoiceNumber: invoice.invoiceNumber,
          docketNumber: invoice.docketNumber,
          customer: {
            name: invoice.billingName || invoice.customer.companyName || invoice.customer.name,
            email: invoice.customer.email,
            gstin: customerGst,
            address: invoice.billingAddress,
            state: invoice.billingState,
            pincode: invoice.billingPincode,
          },
          amounts: {
            taxableAmount: Number(invoice.taxableAmount),
            gstRate: Number(invoice.gstRate),
            cgst: Number(invoice.cgstAmount),
            sgst: Number(invoice.sgstAmount),
            igst: Number(invoice.igstAmount),
            totalTax: Number(invoice.totalTax),
            totalAmount: Number(invoice.totalAmount),
          },
          refrensStatus: invoice.refrensStatus,
        },
      });
    } catch (error) {
      console.error('Refrens preview failed:', error.message);

      return res.status(500).json({
        success: false,
        message: 'Unable to generate invoice preview.',
      });
    }
  }
);


router.post(
  '/refrens/create-test/:invoiceId',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const invoice = await prisma.shipmentInvoice.findUnique({
        where: { id: req.params.invoiceId },
        include: {
          customer: {
            select: {
              name: true,
              email: true,
              companyName: true,
            },
          },
          shipment: {
            select: {
              docketNumber: true,
            },
          },
        },
      });

      if (!invoice) {
        return res.status(404).json({
          success: false,
          message: 'ShipNext invoice not found.',
        });
      }

      if (invoice.refrensInvoiceId) {
        return res.status(409).json({
          success: false,
          message: 'This invoice is already synced with Refrens.',
          refrensInvoiceId: invoice.refrensInvoiceId,
        });
      }

      const payload = {
        invoiceTitle: `ShipNext Shipping Invoice - ${invoice.docketNumber}`,
        invoiceNumber: invoice.invoiceNumber,
        invoiceDate: invoice.invoiceDate.toISOString(),
        invoiceType: 'INVOICE',
        currency: 'INR',

        billedTo: {
          name:
            invoice.billingName ||
            invoice.customer.companyName ||
            invoice.customer.name,
          street: invoice.billingAddress || undefined,
          pincode: invoice.billingPincode || undefined,
          gstState: process.env.REFRENS_GST_STATE_CODE || '24',
          country: 'IN',
          email: invoice.customer.email || undefined,
        },

        items: [
  {
    name: `Shipping Charges - ${invoice.docketNumber}`,
    rate: Number(invoice.shippingCharge),
    quantity: 1,
    gstRate: Number(invoice.gstRate),
  },

  ...(Number(invoice.codCharge) > 0
    ? [
        {
          name: `COD Service Fee - ${invoice.docketNumber}`,
          rate: Number(invoice.codCharge),
          quantity: 1,
          gstRate: 0,
        },
      ]
    : []),
],
      };

      const result = await createRefrensInvoice({
        invoiceId: invoice.id,
        payload,
      });

      await prisma.shipmentInvoice.update({
        where: { id: invoice.id },
        data: {
          refrensInvoiceId: result.refrensInvoiceId,
          refrensInvoiceNumber: result.refrensInvoiceNumber,
          refrensPdfUrl: result.refrensPdfUrl,
          refrensStatus: 'GENERATED',
        },
      });

      return res.json({
        success: true,
        message: 'Test invoice created successfully in Refrens.',
        refrens: result,
      });
    } catch (error) {
      console.error('Refrens test invoice creation failed:', error);

      return res.status(502).json({
        success: false,
        message: error.message,
      });
    }
  }
);

// ==========================================
// ADMIN BILLING - FETCH ALL INVOICES
// ==========================================
router.get(
  '/billing',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const invoices = await prisma.shipmentInvoice.findMany({
        orderBy: {
          invoiceDate: 'desc',
        },
        include: {
          customer: {
            select: {
              name: true,
              email: true,
              companyName: true,
            },
          },
        },
      });

      return res.json({
        success: true,
        total: invoices.length,
        invoices,
      });
    } catch (error) {
      console.error('Admin billing fetch failed:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to fetch billing records.',
      });
    }
  }
);

// ==========================================
// ADMIN RTO MANAGEMENT — FETCH RTO SHIPMENTS
// ==========================================
router.get(
  '/rto-management',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const shipments = await prisma.shipment.findMany({
        where: {
          status: 'RTO',
        },
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
            },
          },
        },
        orderBy: {
          updatedAt: 'desc',
        },
      });

      const references = shipments.map((shipment) => ({
        debit: `RTO-DEBIT-${shipment.id}`,
        credit: `RTO-CREDIT-${shipment.id}`,
      }));

      const debitReferences = references.map((item) => item.debit);
      const creditReferences = references.map((item) => item.credit);

      const [debitTransactions, creditTransactions] = await Promise.all([
        debitReferences.length
          ? prisma.walletTransaction.findMany({
              where: { reference: { in: debitReferences } },
              select: { reference: true, amount: true, createdAt: true },
            })
          : [],
        creditReferences.length
          ? prisma.companyWalletTransaction.findMany({
              where: { reference: { in: creditReferences } },
              select: { reference: true, amount: true, createdAt: true },
            })
          : [],
      ]);

      const debitMap = new Map(
        debitTransactions.map((item) => [item.reference, item])
      );

      const creditMap = new Map(
        creditTransactions.map((item) => [item.reference, item])
      );

      const records = shipments.map((shipment) => {
        const debit = debitMap.get(`RTO-DEBIT-${shipment.id}`);
        const credit = creditMap.get(`RTO-CREDIT-${shipment.id}`);

        return {
          ...shipment,
          rtoCharge: shipment.shippingCharge?.toString() || '0.00',
          rtoDebitStatus: debit ? 'DEDUCTED' : 'NOT_DEDUCTED',
          companyCreditStatus: credit ? 'CREDITED' : 'NOT_CREDITED',
          rtoDebitDate: debit?.createdAt || null,
          companyCreditDate: credit?.createdAt || null,
        };
      });

      const totalCharges = records.reduce(
        (total, item) => total + Number(item.rtoCharge || 0),
        0
      );

      const successfulSettlements = records.filter(
        (item) =>
          item.rtoDebitStatus === 'DEDUCTED' &&
          item.companyCreditStatus === 'CREDITED'
      ).length;

      return res.json({
        success: true,
        summary: {
          totalRTO: records.length,
          totalCharges: totalCharges.toFixed(2),
          successfulSettlements,
          pendingSettlements: records.length - successfulSettlements,
        },
        shipments: records,
      });
    } catch (error) {
      console.error('Admin RTO management error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve RTO management records.',
      });
    }
  }
);


module.exports = router;
