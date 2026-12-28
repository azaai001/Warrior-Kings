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
#include "WarriorKings/WarriorKingsBlades.h"
#include "WarriorKings/WarriorKingsIdiaMask.h"
#include "WarriorKings/WarriorKingsInvader.h"
#include "WarriorKings/WarriorKingsMaskPickup.h"
#include "WarriorKings/WarriorKingsAnimComponent.h"
#include "WarriorKings/WarriorKingsArrow.h"
#include "WarriorKings/WarriorKingsWarriorMesh.h"
#include "WarriorKings/WarriorKingsWorldSubsystem.h"
#include "ProceduralMeshComponent.h"

#include UE_INLINE_GENERATED_CPP_BY_NAME(WarriorKingsAsoro)

namespace WarriorSprint
{
	// Speeds in cm/s: 100 is one metre per second.
	constexpr float JogSpeed = 500.0f;
	constexpr float SprintSpeed = 720.0f;
	constexpr float SprintSpeedRanged = 670.0f;
	constexpr float TacticalSpeed = 850.0f;
	constexpr float TacticalSpeedRanged = 800.0f;

	constexpr float DoubleTapTime = 0.3f;
	// Tactical sprint with the rifle or bow lasts this long. With the ada it has no limit.
	constexpr float StaminaSeconds = 4.0f;
	constexpr float StaminaRestSeconds = 1.0f;
	constexpr float StaminaRefillSeconds = 5.0f;
	constexpr float StaminaToStart = 1.0f;
	// How long the rifle or bow needs to come up after a sprint.
	constexpr float SprintOutSeconds = 0.2f;

	constexpr float SprintWiden = 6.0f;
	constexpr float TacticalWiden = 10.0f;
	constexpr float ViewEaseSpeed = 7.0f;
}

AWarriorKingsAsoro::AWarriorKingsAsoro()
{
	PrimaryActorTick.bCanEverTick = true;

	GetCapsuleComponent()->InitCapsuleSize(42.0f, 96.0f);
	bUseControllerRotationYaw = false;
	GetCharacterMovement()->bOrientRotationToMovement = true;
	GetCharacterMovement()->RotationRate = FRotator(0.0f, 1080.0f, 0.0f);
	GetCharacterMovement()->MaxWalkSpeed = WarriorSprint::JogSpeed;
	GetCharacterMovement()->MaxAcceleration = 5000.0f;
	GetCharacterMovement()->BrakingDecelerationWalking = 4500.0f;
	GetCharacterMovement()->GroundFriction = 10.0f;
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
	TacticalStamina = WarriorSprint::StaminaSeconds;
	BaseFieldOfView = FollowCamera->FieldOfView;
	BuildArmor();
	ApplyMaskVisual();
}

void AWarriorKingsAsoro::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	BladeCooldown = FMath::Max(0.0f, BladeCooldown - DeltaSeconds);
	WeaponCooldown = FMath::Max(0.0f, WeaponCooldown - DeltaSeconds);
	MuzzleFlashRemaining = FMath::Max(0.0f, MuzzleFlashRemaining - DeltaSeconds);
	if (MuzzleFlash != nullptr)
	{
		MuzzleFlash->SetHiddenInGame(MuzzleFlashRemaining <= 0.0f);
	}
	ResolveWeaponEvents();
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

	if (WarriorAnim != nullptr && WarriorAnim->IsLoaded())
	{
		WarriorAnim->SetLocomotion(GetVelocity().Size2D());
		const FVector HeadLocal = WarriorAnim->GetHeadRelativeLocation() + FVector(0.0f, 0.0f, -96.0f);
		const FVector Delta = HeadLocal - LastMaskHead;
		if (!LastMaskHead.IsNearlyZero())
		{
			for (UStaticMeshComponent* Piece : IdiaMaskPieces)
			{
				if (Piece != nullptr)
				{
					Piece->AddRelativeLocation(Delta);
				}
			}
			if (MaskMesh != nullptr)
			{
				MaskMesh->AddRelativeLocation(Delta);
			}
		}
		LastMaskHead = HeadLocal;
	}

	if (bCombatEnabled && !IsDefeated())
	{
		PollControls(DeltaSeconds);
	}
	else
	{
		StopSprint();
	}
	UpdateSprintView(DeltaSeconds);
}

void AWarriorKingsAsoro::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
	Super::SetupPlayerInputComponent(PlayerInputComponent);
}

void AWarriorKingsAsoro::SetCombatEnabled(bool bEnabled)
{
	bCombatEnabled = bEnabled;
	bFireQueued = false;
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

	FString WeaponName = TEXT("Ada");
	if (bCeremonialBladeVisible)
	{
		WeaponName = TEXT("Eben");
	}
	else if (EquippedWeapon == EWarriorKingsWeapon::Rifle)
	{
		WeaponName = TEXT("Rifle");
	}
	else if (EquippedWeapon == EWarriorKingsWeapon::Bow)
	{
		WeaponName = TEXT("Bow");
	}

	FString Line = FString::Printf(TEXT("Asoro   Health %.0f / %.0f   %s   Weapon: %s"), Health, MaxHealth, *MaskName, *WeaponName);
	if (IsVanished())
	{
		Line += TEXT("   Vanished");
	}
	if (EquippedWeapon != EWarriorKingsWeapon::Ada && TacticalStamina < WarriorSprint::StaminaSeconds)
	{
		// In steps of ten, so the on-screen text is not rebuilt every frame.
		Line += FString::Printf(TEXT("   Stamina %d%%"), FMath::RoundToInt(TacticalStamina / WarriorSprint::StaminaSeconds * 10.0f) * 10);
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

void AWarriorKingsAsoro::SelectWeapon(EWarriorKingsWeapon Weapon)
{
	if (!bCombatEnabled || bCeremonialBladeVisible || IsDefeated())
	{
		return;
	}
	if (Weapon != EWarriorKingsWeapon::Ada && (WarriorAnim == nullptr || !WarriorAnim->HasRangedWeapons()))
	{
		return;
	}
	EquippedWeapon = Weapon;
	bFireQueued = false;
	if (WarriorAnim != nullptr)
	{
		WarriorAnim->SetEquippedWeapon(Weapon);
	}
	if (UWarriorKingsWorldSubsystem* Slice = GetSlice())
	{
		Slice->RefreshHud();
	}
}

void AWarriorKingsAsoro::CycleWeapon(int32 Direction)
{
	const int32 Current = static_cast<int32>(EquippedWeapon);
	const int32 Next = (Current + Direction + 3) % 3;
	SelectWeapon(static_cast<EWarriorKingsWeapon>(Next));
}

void AWarriorKingsAsoro::TryUseWeapon()
{
	if (EquippedWeapon == EWarriorKingsWeapon::Ada || bCeremonialBladeVisible)
	{
		TryBladeStrike();
		return;
	}
	if (WeaponCooldown > 0.0f || IsDefeated() || !bCombatEnabled)
	{
		return;
	}

	if (SprintOutRemaining > 0.0f)
	{
		// Fired out of a sprint: stop sprinting now and shoot as soon as the weapon is up.
		bFireQueued = true;
		StopSprint();
		return;
	}

	WeaponCooldown = EquippedWeapon == EWarriorKingsWeapon::Rifle ? 3.4f : 2.2f;
	if (WarriorAnim != nullptr && WarriorAnim->IsLoaded())
	{
		WarriorAnim->PlayAttack();
	}
	else if (EquippedWeapon == EWarriorKingsWeapon::Rifle)
	{
		FireRifle();
	}
	else
	{
		ReleaseArrow();
	}
}

void AWarriorKingsAsoro::ResolveWeaponEvents()
{
	if (WarriorAnim == nullptr || !WarriorAnim->IsLoaded())
	{
		return;
	}
	if (WarriorAnim->ConsumeRifleShot())
	{
		FireRifle();
	}
	if (WarriorAnim->ConsumeBowRelease())
	{
		ReleaseArrow();
	}
}

FVector AWarriorKingsAsoro::GetAimDirection() const
{
	if (FollowCamera != nullptr)
	{
		return FollowCamera->GetForwardVector();
	}
	return GetActorForwardVector();
}

void AWarriorKingsAsoro::ShowMuzzleFlash(const FVector& WorldLocation)
{
	if (MuzzleFlash == nullptr)
	{
		return;
	}
	MuzzleFlash->SetWorldLocation(WorldLocation);
	MuzzleFlash->SetHiddenInGame(false);
	MuzzleFlashRemaining = 0.12f;
}

void AWarriorKingsAsoro::FireRifle()
{
	const FVector Aim = GetAimDirection();
	FVector Start = GetActorLocation() + FVector(0.0f, 0.0f, 60.0f);
	if (FollowCamera != nullptr)
	{
		Start = FollowCamera->GetComponentLocation();
	}
	const FVector Muzzle = (WarriorAnim != nullptr && WarriorAnim->IsLoaded()) ? WarriorAnim->GetMuzzleWorldLocation() : Start;
	ShowMuzzleFlash(Muzzle);

	AWarriorKingsInvader* Best = nullptr;
	float BestAlong = 4500.0f;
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
		const float Along = FVector::DotProduct(ToTarget, Aim);
		if (Along < 40.0f || Along > BestAlong)
		{
			continue;
		}
		const FVector Closest = Start + Aim * Along;
		if (FVector::Dist(Closest, Invader->GetActorLocation()) <= 90.0f)
		{
			Best = Invader;
			BestAlong = Along;
		}
	}
	if (Best != nullptr)
	{
		Best->ReceiveBladeHit(32.0f);
	}
}

void AWarriorKingsAsoro::ReleaseArrow()
{
	const FVector Aim = GetAimDirection();
	FVector Start = GetActorLocation() + FVector(0.0f, 0.0f, 70.0f);
	if (WarriorAnim != nullptr && WarriorAnim->IsLoaded())
	{
		Start = WarriorAnim->GetArrowWorldLocation();
	}
	if (UWorld* World = GetWorld())
	{
		FActorSpawnParameters Params;
		Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		if (AWarriorKingsArrow* Arrow = World->SpawnActor<AWarriorKingsArrow>(Start, Aim.Rotation(), Params))
		{
			Arrow->Launch(Start, Aim, 26.0f);
		}
	}
}

void AWarriorKingsAsoro::TryBladeStrike()
{
	if (BladeCooldown > 0.0f || IsDefeated() || !bCombatEnabled)
	{
		return;
	}

	StopSprint();
	BladeCooldown = 0.42f;
	StrikeFlash = 0.16f;
	if (WarriorAnim != nullptr && WarriorAnim->IsLoaded())
	{
		WarriorAnim->PlayAttack();
	}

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

UStaticMeshComponent* AWarriorKingsAsoro::AddArmorPiece(UStaticMesh* Mesh, const FVector& Location, const FRotator& Rotation, const FVector& Scale, const FLinearColor& Color)
{
	UStaticMeshComponent* Piece = NewObject<UStaticMeshComponent>(this);
	Piece->SetupAttachment(RootComponent);
	Piece->SetStaticMesh(Mesh);
	Piece->SetRelativeLocation(Location);
	Piece->SetRelativeRotation(Rotation);
	Piece->SetRelativeScale3D(Scale);
	Piece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Piece->RegisterComponent();

	if (UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
	{
		if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, this))
		{
			Mid->SetVectorParameterValue(TEXT("Color"), Color);
			Mid->SetVectorParameterValue(TEXT("BaseColor"), Color);
			Piece->SetMaterial(0, Mid);
		}
	}

	ArmorPieces.Add(Piece);
	return Piece;
}

void AWarriorKingsAsoro::BuildArmor()
{
	UStaticMesh* Cylinder = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	if (Cylinder == nullptr || Sphere == nullptr || Cube == nullptr)
	{
		return;
	}

	const FLinearColor DarkMetal(0.08f, 0.07f, 0.07f);
	const FLinearColor Plate(0.16f, 0.13f, 0.11f);
	const FLinearColor Trim(0.62f, 0.52f, 0.34f);
	const FLinearColor Skin(0.32f, 0.20f, 0.13f);

	// The old simple body pieces stay unused. The third-person camera shows the full armor.
	if (BodyMesh) { BodyMesh->SetHiddenInGame(true); }
	if (CollarMesh) { CollarMesh->SetHiddenInGame(true); }

	AddArmorPiece(Cylinder, FVector(0.0f, 0.0f, -8.0f), FRotator::ZeroRotator, FVector(0.62f, 0.46f, 1.05f), DarkMetal);
	AddArmorPiece(Cube, FVector(8.0f, 0.0f, 28.0f), FRotator::ZeroRotator, FVector(0.42f, 0.62f, 0.72f), Plate);
	AddArmorPiece(Cube, FVector(18.0f, 0.0f, 46.0f), FRotator::ZeroRotator, FVector(0.08f, 0.50f, 0.08f), Trim);
	AddArmorPiece(Cube, FVector(18.0f, 0.0f, 28.0f), FRotator::ZeroRotator, FVector(0.08f, 0.46f, 0.06f), Trim);
	AddArmorPiece(Cube, FVector(18.0f, 0.0f, 12.0f), FRotator::ZeroRotator, FVector(0.08f, 0.40f, 0.06f), Trim);

	// Raised lighter bands suggest engraved scrollwork without a texture.
	for (int32 Index = 0; Index < 6; ++Index)
	{
		const float Side = (Index % 2 == 0) ? -1.0f : 1.0f;
		const float Height = 18.0f + static_cast<float>(Index / 2) * 14.0f;
		AddArmorPiece(Cylinder, FVector(20.0f, Side * 12.0f, Height), FRotator(0.0f, 0.0f, 90.0f), FVector(0.10f, 0.10f, 0.04f), Trim);
	}

	// Layered shoulder guards.
	AddArmorPiece(Cube, FVector(0.0f, -42.0f, 52.0f), FRotator(0.0f, 0.0f, 18.0f), FVector(0.55f, 0.38f, 0.16f), Plate);
	AddArmorPiece(Cube, FVector(-4.0f, -50.0f, 42.0f), FRotator(0.0f, 0.0f, 28.0f), FVector(0.48f, 0.34f, 0.12f), DarkMetal);
	AddArmorPiece(Cube, FVector(-8.0f, -56.0f, 32.0f), FRotator(0.0f, 0.0f, 36.0f), FVector(0.40f, 0.28f, 0.10f), Plate);
	AddArmorPiece(Cube, FVector(0.0f, 42.0f, 52.0f), FRotator(0.0f, 0.0f, -18.0f), FVector(0.55f, 0.38f, 0.16f), Plate);
	AddArmorPiece(Cube, FVector(-4.0f, 50.0f, 42.0f), FRotator(0.0f, 0.0f, -28.0f), FVector(0.48f, 0.34f, 0.12f), DarkMetal);
	AddArmorPiece(Cube, FVector(-8.0f, 56.0f, 32.0f), FRotator(0.0f, 0.0f, -36.0f), FVector(0.40f, 0.28f, 0.10f), Plate);
	AddArmorPiece(Cube, FVector(0.0f, -42.0f, 58.0f), FRotator(0.0f, 0.0f, 18.0f), FVector(0.50f, 0.34f, 0.04f), Trim);
	AddArmorPiece(Cube, FVector(0.0f, 42.0f, 58.0f), FRotator(0.0f, 0.0f, -18.0f), FVector(0.50f, 0.34f, 0.04f), Trim);

	// Arms and bracers.
	AddArmorPiece(Cylinder, FVector(4.0f, -34.0f, 18.0f), FRotator(0.0f, 0.0f, 12.0f), FVector(0.18f, 0.18f, 0.42f), DarkMetal);
	AddArmorPiece(Cylinder, FVector(4.0f, 34.0f, 18.0f), FRotator(0.0f, 0.0f, -12.0f), FVector(0.18f, 0.18f, 0.42f), DarkMetal);
	AddArmorPiece(Cylinder, FVector(10.0f, -38.0f, -8.0f), FRotator(70.0f, 0.0f, 0.0f), FVector(0.20f, 0.20f, 0.38f), Plate);
	AddArmorPiece(Cylinder, FVector(10.0f, 38.0f, -8.0f), FRotator(-70.0f, 0.0f, 0.0f), FVector(0.20f, 0.20f, 0.38f), Plate);
	AddArmorPiece(Cylinder, FVector(10.0f, -38.0f, 4.0f), FRotator(70.0f, 0.0f, 0.0f), FVector(0.22f, 0.22f, 0.05f), Trim);
	AddArmorPiece(Cylinder, FVector(10.0f, 38.0f, 4.0f), FRotator(-70.0f, 0.0f, 0.0f), FVector(0.22f, 0.22f, 0.05f), Trim);

	// Armored skirt panels.
	AddArmorPiece(Cube, FVector(16.0f, 0.0f, -28.0f), FRotator::ZeroRotator, FVector(0.10f, 0.42f, 0.55f), Plate);
	AddArmorPiece(Cube, FVector(-14.0f, 0.0f, -28.0f), FRotator::ZeroRotator, FVector(0.10f, 0.40f, 0.50f), DarkMetal);
	AddArmorPiece(Cube, FVector(2.0f, -28.0f, -26.0f), FRotator(0.0f, 0.0f, 8.0f), FVector(0.28f, 0.10f, 0.48f), Plate);
	AddArmorPiece(Cube, FVector(2.0f, 28.0f, -26.0f), FRotator(0.0f, 0.0f, -8.0f), FVector(0.28f, 0.10f, 0.48f), Plate);
	AddArmorPiece(Cube, FVector(18.0f, 0.0f, -8.0f), FRotator::ZeroRotator, FVector(0.06f, 0.36f, 0.05f), Trim);

	// Legs, knees, and shins.
	AddArmorPiece(Cylinder, FVector(0.0f, -16.0f, -48.0f), FRotator::ZeroRotator, FVector(0.20f, 0.20f, 0.42f), DarkMetal);
	AddArmorPiece(Cylinder, FVector(0.0f, 16.0f, -48.0f), FRotator::ZeroRotator, FVector(0.20f, 0.20f, 0.42f), DarkMetal);
	AddArmorPiece(Sphere, FVector(8.0f, -16.0f, -62.0f), FRotator::ZeroRotator, FVector(0.22f, 0.22f, 0.20f), Plate);
	AddArmorPiece(Sphere, FVector(8.0f, 16.0f, -62.0f), FRotator::ZeroRotator, FVector(0.22f, 0.22f, 0.20f), Plate);
	AddArmorPiece(Cylinder, FVector(2.0f, -16.0f, -82.0f), FRotator::ZeroRotator, FVector(0.18f, 0.18f, 0.36f), Plate);
	AddArmorPiece(Cylinder, FVector(2.0f, 16.0f, -82.0f), FRotator::ZeroRotator, FVector(0.18f, 0.18f, 0.36f), Plate);
	AddArmorPiece(Cylinder, FVector(2.0f, -16.0f, -70.0f), FRotator::ZeroRotator, FVector(0.20f, 0.20f, 0.04f), Trim);
	AddArmorPiece(Cylinder, FVector(2.0f, 16.0f, -70.0f), FRotator::ZeroRotator, FVector(0.20f, 0.20f, 0.04f), Trim);

	if (HeadMesh != nullptr)
	{
		HeadMesh->SetStaticMesh(Sphere);
		HeadMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 78.0f));
		HeadMesh->SetRelativeScale3D(FVector(0.40f, 0.40f, 0.40f));
		HeadMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		if (UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
		{
			if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, this))
			{
				Mid->SetVectorParameterValue(TEXT("Color"), Skin);
				HeadMesh->SetMaterial(0, Mid);
			}
		}
	}

	if (BladeMesh != nullptr)
	{
		BladeMesh->SetStaticMesh(nullptr);
		BladeMesh->SetRelativeLocation(FVector(36.0f, 28.0f, 20.0f));
		BladeMesh->SetRelativeRotation(FRotator(0.0f, 0.0f, 20.0f));
		BladeMesh->SetRelativeScale3D(FVector::OneVector);
		BladeMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		BladeMesh->SetHiddenInGame(true);
		WarriorKingsBlades::BuildAda(this, BladeMesh, AdaPieces);
	}

	WarriorKingsBlades::BuildEben(this, GetRootComponent(), EbenPieces);
	for (UStaticMeshComponent* Piece : EbenPieces)
	{
		if (Piece != nullptr)
		{
			Piece->SetRelativeLocation(Piece->GetRelativeLocation() + FVector(-28.0f, -34.0f, 10.0f));
		}
	}
	if (UStaticMesh* SphereMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere")))
	{
		MuzzleFlash = NewObject<UStaticMeshComponent>(this);
		MuzzleFlash->SetupAttachment(GetRootComponent());
		MuzzleFlash->SetStaticMesh(SphereMesh);
		MuzzleFlash->SetRelativeScale3D(FVector(0.18f));
		MuzzleFlash->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		MuzzleFlash->SetHiddenInGame(true);
		MuzzleFlash->RegisterComponent();
		if (UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
		{
			if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, this))
			{
				Mid->SetVectorParameterValue(TEXT("Color"), FLinearColor(1.0f, 0.72f, 0.22f));
				MuzzleFlash->SetMaterial(0, Mid);
			}
		}
	}

	SetCeremonialBladeVisible(true);

	if (MaskMesh != nullptr)
	{
		MaskMesh->SetStaticMesh(Sphere);
		MaskMesh->SetRelativeLocation(FVector(16.0f, 0.0f, 78.0f));
		MaskMesh->SetRelativeScale3D(FVector(0.28f, 0.18f, 0.34f));
		MaskMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		if (UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
		{
			if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, this))
			{
				Mid->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.55f, 0.36f, 0.16f));
				MaskMesh->SetMaterial(0, Mid);
			}
		}
	}

	WarriorKingsIdiaMask::Build(this, GetRootComponent(), IdiaMaskPieces, 0.85f);
	for (UStaticMeshComponent* Piece : IdiaMaskPieces)
	{
		if (Piece != nullptr)
		{
			Piece->SetRelativeLocation(Piece->GetRelativeLocation() + FVector(18.0f, 0.0f, 78.0f));
		}
	}
	WarriorKingsIdiaMask::SetVisible(IdiaMaskPieces, false);

	WarriorAnim = NewObject<UWarriorKingsAnimComponent>(this);
	WarriorAnim->RegisterComponent();
	if (WarriorAnim->LoadWarrior(GetRootComponent(), FVector(0.0f, 0.0f, -96.0f)))
	{
		bUsingWarriorModel = true;
		LastMaskHead = WarriorAnim->GetHeadRelativeLocation() + FVector(0.0f, 0.0f, -96.0f);
		const FVector MaskAtHead = LastMaskHead + FVector(14.0f, 0.0f, -2.0f);
		for (UStaticMeshComponent* Piece : IdiaMaskPieces)
		{
			if (Piece != nullptr)
			{
				Piece->SetRelativeLocation(Piece->GetRelativeLocation() - FVector(18.0f, 0.0f, 78.0f) + MaskAtHead);
			}
		}
		if (MaskMesh != nullptr)
		{
			MaskMesh->SetRelativeLocation(MaskAtHead);
		}
	}
	else
	{
		WarriorAnim->DestroyComponent();
		WarriorAnim = nullptr;
		WarriorMesh = WarriorKingsWarriorMesh::Attach(this, GetRootComponent(), FVector(0.0f, 0.0f, -96.0f));
		bUsingWarriorModel = WarriorMesh != nullptr;
	}
	if (bUsingWarriorModel)
	{
		if (HeadMesh) { HeadMesh->SetHiddenInGame(true); }
		for (UStaticMeshComponent* Piece : ArmorPieces)
		{
			if (Piece != nullptr)
			{
				Piece->SetHiddenInGame(true);
			}
		}
		if (WarriorAnim == nullptr)
		{
			for (UStaticMeshComponent* Piece : IdiaMaskPieces)
			{
				if (Piece != nullptr)
				{
					Piece->SetRelativeLocation(Piece->GetRelativeLocation() + FVector(6.0f, 0.0f, -8.0f));
				}
			}
			if (MaskMesh != nullptr)
			{
				MaskMesh->SetRelativeLocation(FVector(24.0f, 0.0f, 70.0f));
			}
		}
		SetPlaceholderVisible(!IsVanished());
	}
}

void AWarriorKingsAsoro::SetCeremonialBladeVisible(bool bVisible)
{
	bCeremonialBladeVisible = bVisible;
	SetPlaceholderVisible(!IsVanished());
}

void AWarriorKingsAsoro::ApplyMaskVisual()
{
	if (MaskMesh == nullptr)
	{
		return;
	}

	const bool bShowWarriorMask = HeldMask == EWarriorKingsMask::WarriorKings && !IsVanished();
	const bool bShowIdiaMask = HeldMask == EWarriorKingsMask::Idia && !IsVanished();
	MaskMesh->SetHiddenInGame(!bShowWarriorMask);
	WarriorKingsIdiaMask::SetVisible(IdiaMaskPieces, bShowIdiaMask);
}

void AWarriorKingsAsoro::SetPlaceholderVisible(bool bVisible)
{
	const bool bHide = !bVisible;
	if (BodyMesh) { BodyMesh->SetHiddenInGame(true); }
	if (CollarMesh) { CollarMesh->SetHiddenInGame(true); }
	if (WarriorAnim)
	{
		WarriorAnim->SetWarriorHidden(bHide);
		WarriorAnim->SetCeremonialHeld(bCeremonialBladeVisible);
	}
	if (WarriorMesh) { WarriorMesh->SetHiddenInGame(bHide || !bUsingWarriorModel); }
	if (HeadMesh) { HeadMesh->SetHiddenInGame(bHide || bUsingWarriorModel); }
	if (BladeMesh) { BladeMesh->SetHiddenInGame(true); }
	if (MaskMesh) { MaskMesh->SetHiddenInGame(bHide || HeldMask != EWarriorKingsMask::WarriorKings); }
	WarriorKingsIdiaMask::SetVisible(IdiaMaskPieces, !bHide && HeldMask == EWarriorKingsMask::Idia);
	for (UStaticMeshComponent* Piece : AdaPieces)
	{
		if (Piece != nullptr)
		{
			Piece->SetHiddenInGame(bHide || bUsingWarriorModel || bCeremonialBladeVisible);
		}
	}
	for (UStaticMeshComponent* Piece : EbenPieces)
	{
		if (Piece != nullptr)
		{
			const bool bModeledEben = WarriorAnim != nullptr && WarriorAnim->HasCeremonialEben();
			Piece->SetHiddenInGame(bHide || !bCeremonialBladeVisible || bModeledEben);
		}
	}
	for (UStaticMeshComponent* Piece : ArmorPieces)
	{
		if (Piece != nullptr)
		{
			Piece->SetHiddenInGame(bHide || bUsingWarriorModel);
		}
	}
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
	const bool bMoving = !FMath::IsNearlyZero(Forward) || !FMath::IsNearlyZero(Right);
	UpdateSprint(DeltaSeconds, PC, bMoving);
	if (bMoving)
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

	if (PC->WasInputKeyJustPressed(EKeys::One))
	{
		SelectWeapon(EWarriorKingsWeapon::Ada);
	}
	if (PC->WasInputKeyJustPressed(EKeys::Two))
	{
		SelectWeapon(EWarriorKingsWeapon::Rifle);
	}
	if (PC->WasInputKeyJustPressed(EKeys::Three))
	{
		SelectWeapon(EWarriorKingsWeapon::Bow);
	}
	if (PC->WasInputKeyJustPressed(EKeys::MouseScrollUp))
	{
		CycleWeapon(1);
	}
	if (PC->WasInputKeyJustPressed(EKeys::MouseScrollDown))
	{
		CycleWeapon(-1);
	}
	if (PC->WasInputKeyJustPressed(EKeys::LeftMouseButton) || (bFireQueued && SprintOutRemaining <= 0.0f))
	{
		bFireQueued = false;
		TryUseWeapon();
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

bool AWarriorKingsAsoro::IsAttackPlaying() const
{
	return WarriorAnim != nullptr && WarriorAnim->IsLoaded() ? WarriorAnim->IsAttacking() : BladeCooldown > 0.0f;
}

void AWarriorKingsAsoro::UpdateSprint(float DeltaSeconds, const APlayerController* PC, bool bMoving)
{
	SprintOutRemaining = FMath::Max(0.0f, SprintOutRemaining - DeltaSeconds);

	const bool bRanged = EquippedWeapon != EWarriorKingsWeapon::Ada;
	const bool bShift = PC->IsInputKeyDown(EKeys::LeftShift);
	const float Now = static_cast<float>(GetWorld()->GetTimeSeconds());
	if (PC->WasInputKeyJustPressed(EKeys::LeftShift))
	{
		// Counted from the last release, so a quick re-tap in the middle of a sprint works as well as a double tap.
		const bool bDoubleTap = LastSprintHeld >= 0.0f && Now - LastSprintHeld <= WarriorSprint::DoubleTapTime;
		bTacticalHeld = bDoubleTap && (!bRanged || TacticalStamina >= WarriorSprint::StaminaToStart);
	}
	if (bShift)
	{
		LastSprintHeld = Now;
	}

	// An attack ends the sprint. Holding Shift picks up a normal sprint again once the attack is over.
	const bool bAttackBusy = bFireQueued || IsAttackPlaying();
	if (!bShift || bAttackBusy || (bRanged && TacticalStamina <= 0.0f))
	{
		bTacticalHeld = false;
	}
	bSprinting = bShift && bMoving && !bAttackBusy;
	bTacticalSprint = bSprinting && bTacticalHeld;
	if (bSprinting)
	{
		SprintOutRemaining = WarriorSprint::SprintOutSeconds;
	}

	if (bTacticalSprint && bRanged)
	{
		TacticalStamina = FMath::Max(0.0f, TacticalStamina - DeltaSeconds);
		StaminaRestRemaining = WarriorSprint::StaminaRestSeconds;
	}
	else
	{
		StaminaRestRemaining = FMath::Max(0.0f, StaminaRestRemaining - DeltaSeconds);
		if (StaminaRestRemaining <= 0.0f)
		{
			TacticalStamina = FMath::Min(WarriorSprint::StaminaSeconds, TacticalStamina + DeltaSeconds * WarriorSprint::StaminaSeconds / WarriorSprint::StaminaRefillSeconds);
		}
	}
	UpdateSpeed();
}

void AWarriorKingsAsoro::StopSprint()
{
	bSprinting = false;
	bTacticalSprint = false;
	bTacticalHeld = false;
	UpdateSpeed();
}

void AWarriorKingsAsoro::UpdateSpeed()
{
	const bool bRanged = EquippedWeapon != EWarriorKingsWeapon::Ada;
	float MaxSpeed = WarriorSprint::JogSpeed;
	if (bTacticalSprint)
	{
		MaxSpeed = bRanged ? WarriorSprint::TacticalSpeedRanged : WarriorSprint::TacticalSpeed;
	}
	else if (bSprinting)
	{
		MaxSpeed = bRanged ? WarriorSprint::SprintSpeedRanged : WarriorSprint::SprintSpeed;
	}
	GetCharacterMovement()->MaxWalkSpeed = MaxSpeed;
}

void AWarriorKingsAsoro::UpdateSprintView(float DeltaSeconds)
{
	// Only widen once he is really moving, so sprinting into a wall does nothing.
	float Widen = 0.0f;
	if (bSprinting && GetVelocity().Size2D() > WarriorSprint::JogSpeed)
	{
		Widen = bTacticalSprint ? WarriorSprint::TacticalWiden : WarriorSprint::SprintWiden;
	}
	FollowCamera->SetFieldOfView(FMath::FInterpTo(FollowCamera->FieldOfView, BaseFieldOfView + Widen, DeltaSeconds, WarriorSprint::ViewEaseSpeed));
}

UWarriorKingsWorldSubsystem* AWarriorKingsAsoro::GetSlice() const
{
	return GetWorld() ? GetWorld()->GetSubsystem<UWarriorKingsWorldSubsystem>() : nullptr;
}
