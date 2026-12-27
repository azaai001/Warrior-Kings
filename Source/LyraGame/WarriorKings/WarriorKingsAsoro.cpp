// Asoro, the playable defender of Benin City.

#include "WarriorKings/WarriorKingsAsoro.h"

#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "GameFramework/SpringArmComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "WarriorKings/WarriorKingsInvader.h"
#include "WarriorKings/WarriorKingsMaskPickup.h"
#include "WarriorKings/WarriorKingsWorldSubsystem.h"

#include UE_INLINE_GENERATED_CPP_BY_NAME(WarriorKingsAsoro)

AWarriorKingsAsoro::AWarriorKingsAsoro()
{
	PrimaryActorTick.bCanEverTick = true;

	GetCapsuleComponent()->InitCapsuleSize(42.0f, 96.0f);
	bUseControllerRotationYaw = false;
	GetCharacterMovement()->bOrientRotationToMovement = true;
	GetCharacterMovement()->RotationRate = FRotator(0.0f, 540.0f, 0.0f);
	GetCharacterMovement()->MaxWalkSpeed = 620.0f;
	GetCharacterMovement()->JumpZVelocity = 520.0f;

	CameraBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
	CameraBoom->SetupAttachment(RootComponent);
	CameraBoom->TargetArmLength = 420.0f;
	CameraBoom->bUsePawnControlRotation = true;
	CameraBoom->SocketOffset = FVector(0.0f, 40.0f, 60.0f);

	FollowCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
	FollowCamera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);
	FollowCamera->bUsePawnControlRotation = false;

	BodyMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BodyMesh"));
	BodyMesh->SetupAttachment(RootComponent);
	HeadMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("HeadMesh"));
	HeadMesh->SetupAttachment(RootComponent);
	CollarMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("CollarMesh"));
	CollarMesh->SetupAttachment(RootComponent);
	BladeMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BladeMesh"));
	BladeMesh->SetupAttachment(RootComponent);
	MaskMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("MaskMesh"));
	MaskMesh->SetupAttachment(RootComponent);

	GetMesh()->SetHiddenInGame(true);
	GetMesh()->SetCollisionEnabled(ECollisionEnabled::NoCollision);
}

void AWarriorKingsAsoro::BeginPlay()
{
	Super::BeginPlay();
	BuildPlaceholderBody();
	ApplyMaskVisual();
}

void AWarriorKingsAsoro::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	BladeCooldown = FMath::Max(0.0f, BladeCooldown - DeltaSeconds);
	VanishCooldown = FMath::Max(0.0f, VanishCooldown - DeltaSeconds);
	PauseCooldown = FMath::Max(0.0f, PauseCooldown - DeltaSeconds);
	StrikeFlash = FMath::Max(0.0f, StrikeFlash - DeltaSeconds);

	if (VanishRemaining > 0.0f)
	{
		VanishRemaining -= DeltaSeconds;
		if (VanishRemaining <= 0.0f)
		{
			VanishRemaining = 0.0f;
			SetPlaceholderVisible(true);
			ApplyMaskVisual();
		}
	}

	if (BladeMesh != nullptr)
	{
		const float Swing = StrikeFlash > 0.0f ? -50.0f : 0.0f;
		BladeMesh->SetRelativeRotation(FRotator(Swing, 0.0f, 20.0f));
	}

	if (bCombatEnabled && !IsDefeated())
	{
		PollControls(DeltaSeconds);
	}
}

void AWarriorKingsAsoro::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
	Super::SetupPlayerInputComponent(PlayerInputComponent);
}

void AWarriorKingsAsoro::SetCombatEnabled(bool bEnabled)
{
	bCombatEnabled = bEnabled;
}

void AWarriorKingsAsoro::ReceiveStrikeDamage(float Damage)
{
	if (IsDefeated() || Damage <= 0.0f)
	{
		return;
	}

	Health = FMath::Max(0.0f, Health - Damage);
	if (IsDefeated())
	{
		if (UWarriorKingsWorldSubsystem* Slice = GetSlice())
		{
			Slice->NotifyAsoroDefeated();
		}
	}
}

FString AWarriorKingsAsoro::GetStatusLine() const
{
	FString MaskName = TEXT("No mask");
	if (HeldMask == EWarriorKingsMask::WarriorKings)
	{
		MaskName = TEXT("Warrior Kings mask");
	}
	else if (HeldMask == EWarriorKingsMask::Idia)
	{
		MaskName = TEXT("Idia mask");
	}

	FString Line = FString::Printf(TEXT("Asoro   Health %.0f / %.0f   %s"), Health, MaxHealth, *MaskName);
	if (IsVanished())
	{
		Line += TEXT("   Vanished");
	}
	return Line;
}

void AWarriorKingsAsoro::TryPickupMask()
{
	UWorld* World = GetWorld();
	if (World == nullptr)
	{
		return;
	}

	TArray<AActor*> Found;
	UGameplayStatics::GetAllActorsOfClass(World, AWarriorKingsMaskPickup::StaticClass(), Found);
	for (AActor* Actor : Found)
	{
		AWarriorKingsMaskPickup* Pickup = Cast<AWarriorKingsMaskPickup>(Actor);
		if (Pickup == nullptr || !Pickup->IsAvailable())
		{
			continue;
		}
		if (FVector::Dist(GetActorLocation(), Pickup->GetActorLocation()) > 220.0f)
		{
			continue;
		}

		const EWarriorKingsMask Kind = Pickup->GetMaskKind();
		Pickup->Collect();
		if (Kind == EWarriorKingsMask::Idia || HeldMask == EWarriorKingsMask::None)
		{
			HeldMask = Kind;
		}
		else if (HeldMask == EWarriorKingsMask::WarriorKings && Kind == EWarriorKingsMask::Idia)
		{
			HeldMask = EWarriorKingsMask::Idia;
		}
		ApplyMaskVisual();
		return;
	}
}

void AWarriorKingsAsoro::TryVanish()
{
	if (HeldMask == EWarriorKingsMask::None || VanishCooldown > 0.0f || IsVanished() || IsDefeated())
	{
		return;
	}

	VanishRemaining = 3.0f;
	VanishCooldown = 8.0f;
	SetPlaceholderVisible(false);
}

void AWarriorKingsAsoro::TryIdiaPause()
{
	if (!HasIdiaMask() || PauseCooldown > 0.0f || IsDefeated())
	{
		return;
	}

	if (UWarriorKingsWorldSubsystem* Slice = GetSlice())
	{
		Slice->PauseEnemyFire(5.0f);
		PauseCooldown = 16.0f;
	}
}

void AWarriorKingsAsoro::TryBladeStrike()
{
	if (BladeCooldown > 0.0f || IsDefeated() || !bCombatEnabled)
	{
		return;
	}

	BladeCooldown = 0.42f;
	StrikeFlash = 0.16f;

	const float Damage = (HeldMask == EWarriorKingsMask::None) ? 28.0f : 84.0f;
	const FVector Start = GetActorLocation();

	TArray<AActor*> Found;
	UGameplayStatics::GetAllActorsOfClass(GetWorld(), AWarriorKingsInvader::StaticClass(), Found);
	for (AActor* Actor : Found)
	{
		AWarriorKingsInvader* Invader = Cast<AWarriorKingsInvader>(Actor);
		if (Invader == nullptr || Invader->IsDefeated())
		{
			continue;
		}

		const FVector ToTarget = Invader->GetActorLocation() - Start;
		if (ToTarget.Size() > 280.0f)
		{
			continue;
		}
		if (FVector::DotProduct(GetActorForwardVector(), ToTarget.GetSafeNormal()) < 0.05f)
		{
			continue;
		}

		Invader->ReceiveBladeHit(Damage);
	}
}

void AWarriorKingsAsoro::BuildPlaceholderBody()
{
	UStaticMesh* Cylinder = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));

	auto Paint = [this, Base](UStaticMeshComponent* Component, UStaticMesh* Mesh, const FVector& Location, const FVector& Scale, const FLinearColor& Color)
	{
		if (Component == nullptr)
		{
			return;
		}
		Component->SetStaticMesh(Mesh);
		Component->SetRelativeLocation(Location);
		Component->SetRelativeScale3D(Scale);
		Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		if (Base != nullptr)
		{
			UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, this);
			if (Mid != nullptr)
			{
				Mid->SetVectorParameterValue(TEXT("Color"), Color);
				Component->SetMaterial(0, Mid);
			}
		}
	};

	Paint(BodyMesh, Cylinder, FVector(0.0f, 0.0f, -10.0f), FVector(0.7f, 0.5f, 1.15f), FLinearColor(0.62f, 0.28f, 0.14f));
	Paint(HeadMesh, Sphere, FVector(0.0f, 0.0f, 78.0f), FVector(0.42f, 0.42f, 0.42f), FLinearColor(0.36f, 0.22f, 0.14f));
	Paint(CollarMesh, Cylinder, FVector(0.0f, 0.0f, 48.0f), FVector(0.85f, 0.85f, 0.18f), FLinearColor(0.75f, 0.2f, 0.12f));
	Paint(BladeMesh, Cube, FVector(46.0f, 28.0f, 10.0f), FVector(0.08f, 0.08f, 1.15f), FLinearColor(0.7f, 0.7f, 0.72f));
	Paint(MaskMesh, Sphere, FVector(18.0f, 0.0f, 78.0f), FVector(0.28f, 0.18f, 0.34f), FLinearColor(0.55f, 0.36f, 0.16f));
}

void AWarriorKingsAsoro::ApplyMaskVisual()
{
	if (MaskMesh == nullptr)
	{
		return;
	}

	MaskMesh->SetHiddenInGame(HeldMask == EWarriorKingsMask::None || IsVanished());
	if (HeldMask == EWarriorKingsMask::Idia)
	{
		MaskMesh->SetRelativeScale3D(FVector(0.32f, 0.2f, 0.4f));
	}
}

void AWarriorKingsAsoro::SetPlaceholderVisible(bool bVisible)
{
	const bool bHide = !bVisible;
	if (BodyMesh) { BodyMesh->SetHiddenInGame(bHide); }
	if (HeadMesh) { HeadMesh->SetHiddenInGame(bHide); }
	if (CollarMesh) { CollarMesh->SetHiddenInGame(bHide); }
	if (BladeMesh) { BladeMesh->SetHiddenInGame(bHide); }
	if (MaskMesh) { MaskMesh->SetHiddenInGame(bHide || HeldMask == EWarriorKingsMask::None); }
}

void AWarriorKingsAsoro::PollControls(float DeltaSeconds)
{
	APlayerController* PC = Cast<APlayerController>(GetController());
	if (PC == nullptr)
	{
		return;
	}

	const float Forward = (PC->IsInputKeyDown(EKeys::W) ? 1.0f : 0.0f) - (PC->IsInputKeyDown(EKeys::S) ? 1.0f : 0.0f);
	const float Right = (PC->IsInputKeyDown(EKeys::D) ? 1.0f : 0.0f) - (PC->IsInputKeyDown(EKeys::A) ? 1.0f : 0.0f);
	if (!FMath::IsNearlyZero(Forward) || !FMath::IsNearlyZero(Right))
	{
		const FRotator Yaw(0.0f, PC->GetControlRotation().Yaw, 0.0f);
		AddMovementInput(FRotationMatrix(Yaw).GetUnitAxis(EAxis::X), Forward);
		AddMovementInput(FRotationMatrix(Yaw).GetUnitAxis(EAxis::Y), Right);
	}

	float MouseX = 0.0f;
	float MouseY = 0.0f;
	PC->GetInputMouseDelta(MouseX, MouseY);
	AddControllerYawInput(MouseX);
	AddControllerPitchInput(-MouseY);

	if (PC->WasInputKeyJustPressed(EKeys::LeftMouseButton))
	{
		TryBladeStrike();
	}
	if (PC->WasInputKeyJustPressed(EKeys::E))
	{
		TryPickupMask();
	}
	if (PC->WasInputKeyJustPressed(EKeys::Q))
	{
		TryVanish();
	}
	if (PC->WasInputKeyJustPressed(EKeys::F))
	{
		TryIdiaPause();
	}
	if (PC->WasInputKeyJustPressed(EKeys::SpaceBar))
	{
		Jump();
	}
}

UWarriorKingsWorldSubsystem* AWarriorKingsAsoro::GetSlice() const
{
	return GetWorld() ? GetWorld()->GetSubsystem<UWarriorKingsWorldSubsystem>() : nullptr;
}
